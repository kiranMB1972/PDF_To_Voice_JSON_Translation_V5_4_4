package com.org.pdfplatform.lang;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The same door to the Language Service, but the work travels through RabbitMQ (lang.transport=rabbit): every request is a message on a queue (lang.ocr, lang.spell,
 * lang.proofread), ANY replica of the Language Service takes it (competing consumers, one at a time each), and the answer comes back to the caller (request / reply).
 * So more replicas mean more throughput, a busy worker never blocks the web threads of this application, and a message that keeps failing lands in lang.dead.
 * The status call still goes straight over HTTP (it asks one instance how it is doing).
 */
@Component
@Primary
@ConditionalOnProperty(prefix = "lang", name = "transport", havingValue = "rabbit")
public class RabbitLanguageGateway extends LanguageGateway {

    static final String EXCHANGE = "lang.exchange";

    private final ObjectMapper mapper = new ObjectMapper();
    private final RabbitTemplate rabbit;

    public RabbitLanguageGateway(@Value("${lang.service.url:http://localhost:8096/api/v1/lang}") String base,
                                 @Value("${lang.service.timeout-ms:150000}") long timeoutMs, ConnectionFactory connections) {
        super(base, timeoutMs);
        this.rabbit = new RabbitTemplate(connections);                  // an own template: its reply timeout must not change the one the job queue uses
        this.rabbit.setReplyTimeout(timeoutMs);
    }

    @Override
    public JsonNode ocr(byte[] image, String lang, int psm) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lang", lang == null || lang.isBlank() ? "en" : lang);
        m.put("psm", psm);
        m.put("imageBase64", Base64.getEncoder().encodeToString(image));
        return rpc("lang.ocr", m);
    }

    @Override
    public JsonNode post(String path, Object body) {
        if ("/spell".equals(path)) return rpc("lang.spell", body);
        if ("/proofread".equals(path)) return rpc("lang.proofread", body);
        return super.post(path, body);
    }

    private JsonNode rpc(String routingKey, Object payload) {
        try {
            MessageProperties props = new MessageProperties();
            props.setContentType("application/json");
            Message reply = rabbit.sendAndReceive(EXCHANGE, routingKey, new Message(mapper.writeValueAsBytes(payload), props));
            if (reply == null) {
                throw new LangServiceException("LANG_TIMEOUT", 504, "No worker answered in time (queue " + routingKey + ")",
                        "Start a language-service worker or add replicas: docker compose -f docker-compose.microservices.yml up -d --scale language-service=3", null);
            }
            JsonNode json = mapper.readTree(reply.getBody());
            if (json != null && json.has("error") && json.get("error").isObject()) {
                String code = json.get("error").path("code").asText("LANG_SERVICE_ERROR");
                int status = switch (code) { case "OCR_LANGUAGE_MISSING" -> 422; case "OCR_BAD_LANGUAGE", "OCR_BAD_IMAGE" -> 400; case "OCR_TIMEOUT" -> 504; default -> 503; };
                throw new LangServiceException(code, status, json.get("error").path("message").asText("The worker could not do it"),
                        "Look at the language service log for the reason.", null);
            }
            return json;
        } catch (IOException e) {
            throw new LangServiceException("LANG_SERVICE_ERROR", 503, "The answer of the worker could not be read: " + e.getMessage(), "Try again.", e);
        } catch (org.springframework.amqp.AmqpException e) {
            throw new LangServiceException("LANG_SERVICE_OFFLINE", 503, "RabbitMQ is not reachable: " + e.getMessage(),
                    "Start RabbitMQ (StartRabbitMQ.bat or docker compose -f docker-compose.microservices.yml up -d rabbitmq) or set lang.transport=http.", e);
        }
    }
}

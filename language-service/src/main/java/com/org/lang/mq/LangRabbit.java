package com.org.lang.mq;

import com.org.lang.ai.ProofreadService;
import com.org.lang.ocr.TesseractOcr;
import com.org.lang.spell.SpellService;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * RabbitMQ workers (switched on with lang.rabbit.enabled=true). Each replica of this service consumes the SAME queues (competing consumers, prefetch 1), so
 * adding replicas adds throughput - nothing in a replica is shared. A listener's return value is sent back to the caller (request / reply), so the main
 * application can ask "read this page" and just wait for the answer. A message that keeps failing goes to the dead-letter queue lang.dead.
 * Payloads are plain JSON maps so that the sender and the worker never need to share Java classes.
 */
@Configuration
@ConditionalOnProperty(prefix = "lang.rabbit", name = "enabled", havingValue = "true")
public class LangRabbit {

    public static final String EXCHANGE = "lang.exchange", DLX = "lang.dlx", OCR = "lang.ocr", SPELL = "lang.spell", PROOFREAD = "lang.proofread", DEAD = "lang.dead";

    @Bean DirectExchange langExchange() { return new DirectExchange(EXCHANGE, true, false); }
    @Bean DirectExchange langDlx() { return new DirectExchange(DLX, true, false); }
    @Bean Queue langDead() { return QueueBuilder.durable(DEAD).build(); }
    @Bean Queue langOcr() { return QueueBuilder.durable(OCR).deadLetterExchange(DLX).deadLetterRoutingKey(DEAD).build(); }
    @Bean Queue langSpell() { return QueueBuilder.durable(SPELL).deadLetterExchange(DLX).deadLetterRoutingKey(DEAD).build(); }
    @Bean Queue langProofread() { return QueueBuilder.durable(PROOFREAD).deadLetterExchange(DLX).deadLetterRoutingKey(DEAD).build(); }
    @Bean Binding bindDead(Queue langDead, DirectExchange langDlx) { return BindingBuilder.bind(langDead).to(langDlx).with(DEAD); }
    @Bean Binding bindOcr(Queue langOcr, DirectExchange langExchange) { return BindingBuilder.bind(langOcr).to(langExchange).with(OCR); }
    @Bean Binding bindSpell(Queue langSpell, DirectExchange langExchange) { return BindingBuilder.bind(langSpell).to(langExchange).with(SPELL); }
    @Bean Binding bindProofread(Queue langProofread, DirectExchange langExchange) { return BindingBuilder.bind(langProofread).to(langExchange).with(PROOFREAD); }
    @Bean MessageConverter langJson() { return new Jackson2JsonMessageConverter(); }

    @Configuration
    @ConditionalOnProperty(prefix = "lang.rabbit", name = "enabled", havingValue = "true")
    public static class Workers {
        private final TesseractOcr ocr;
        private final SpellService spell;
        private final ProofreadService proofreader;

        public Workers(TesseractOcr ocr, SpellService spell, ProofreadService proofreader) {
            this.ocr = ocr;
            this.spell = spell;
            this.proofreader = proofreader;
        }

        private static Map<String, Object> fail(String code, String message) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("error", Map.of("code", code, "message", String.valueOf(message)));
            return m;
        }

        /** {lang, psm, imageBase64}  ->  {text, lang, millis}  or  {error:{code,message}} */
        @RabbitListener(queues = OCR, concurrency = "1-2")
        public Map<String, Object> ocr(Map<String, Object> req) {
            try {
                byte[] png = Base64.getDecoder().decode(String.valueOf(req.get("imageBase64")));
                TesseractOcr.Result r = ocr.read(png, String.valueOf(req.getOrDefault("lang", "en")), req.get("psm") instanceof Number n ? n.intValue() : 3);
                return Map.of("text", r.text(), "lang", r.lang(), "millis", r.millis(), "characters", r.characters());
            } catch (TesseractOcr.OcrException e) {
                return fail(e.code(), e.getMessage());
            } catch (RuntimeException e) {
                return fail("OCR_FAILED", e.getMessage());
            }
        }

        /** {lang, text, suggestions}  ->  the spell result */
        @RabbitListener(queues = SPELL, concurrency = "1-4")
        public Object spell(Map<String, Object> req) {
            try {
                return spell.check(String.valueOf(req.get("lang")), String.valueOf(req.get("text")), req.get("suggestions") instanceof Number n ? n.intValue() : 3);
            } catch (RuntimeException e) {
                return fail("LANG_ERROR", e.getMessage());
            }
        }

        /** {lang, text, ai}  ->  the proofread result (AI answers are slow on a CPU: this queue is where replicas pay off) */
        @RabbitListener(queues = PROOFREAD, concurrency = "1-2")
        public Map<String, Object> proofread(Map<String, Object> req) {
            try {
                return proofreader.proofread(String.valueOf(req.get("lang")), String.valueOf(req.get("text")), !Boolean.FALSE.equals(req.get("ai")));
            } catch (RuntimeException e) {
                return fail("LANG_ERROR", e.getMessage());
            }
        }
    }
}

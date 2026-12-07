package com.org.studio.notify;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

/** Twilio SMS (plain REST, no SDK = one dependency less) and e-mail. Both OFF by default; every failure is only logged. */
@Service
public class NotifyService implements Notifier {
    private static final Logger log = LoggerFactory.getLogger(NotifyService.class);
    private final ObjectProvider<JavaMailSender> mail;
    private final boolean smsOn, mailOn;
    private final String sid, token, from, mailFrom;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    public NotifyService(ObjectProvider<JavaMailSender> mail,
                         @Value("${studio.notify.sms.enabled:false}") boolean smsOn, @Value("${studio.notify.email.enabled:false}") boolean mailOn,
                         @Value("${studio.notify.twilio.account-sid:}") String sid, @Value("${studio.notify.twilio.auth-token:}") String token,
                         @Value("${studio.notify.twilio.from:}") String from, @Value("${studio.notify.email.from:}") String mailFrom) {
        this.mail = mail; this.smsOn = smsOn; this.mailOn = mailOn; this.sid = sid; this.token = token; this.from = from; this.mailFrom = mailFrom;
    }

    @Override
    public void send(String to, String phone, String subject, String text) {
        if (mailOn && to != null && !to.isBlank()) {
            try {
                JavaMailSender s = mail.getIfAvailable();
                if (s != null) { SimpleMailMessage m = new SimpleMailMessage(); m.setFrom(mailFrom); m.setTo(to); m.setSubject(subject); m.setText(text); s.send(m); }
            } catch (Exception e) { log.warn("E-mail notice failed: {}", e.toString()); }
        }
        if (smsOn && phone != null && !phone.isBlank() && !sid.isBlank()) {
            try {
                String body = "To=" + URLEncoder.encode(phone, StandardCharsets.UTF_8) + "&From=" + URLEncoder.encode(from, StandardCharsets.UTF_8)
                        + "&Body=" + URLEncoder.encode(subject + ": " + text, StandardCharsets.UTF_8);
                HttpRequest r = HttpRequest.newBuilder(URI.create("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json"))
                        .timeout(Duration.ofSeconds(15)).header("Content-Type", "application/x-www-form-urlencoded")
                        .header("Authorization", "Basic " + Base64.getEncoder().encodeToString((sid + ":" + token).getBytes(StandardCharsets.UTF_8)))
                        .POST(HttpRequest.BodyPublishers.ofString(body)).build();
                HttpResponse<String> resp = http.send(r, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 300) log.warn("Twilio answered {}", resp.statusCode());
            } catch (Exception e) { log.warn("SMS notice failed: {}", e.toString()); }
        }
    }
}

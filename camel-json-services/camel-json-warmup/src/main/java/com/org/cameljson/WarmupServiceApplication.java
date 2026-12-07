/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. It is not part of any existing service or button. */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-warmup (port 8104) - decides WHEN the page may load one more language model that is already on this PC (never a download), and which one. */
@SpringBootApplication
public class WarmupServiceApplication {
    public static void main(String[] args) { SpringApplication.run(WarmupServiceApplication.class, args); }
}

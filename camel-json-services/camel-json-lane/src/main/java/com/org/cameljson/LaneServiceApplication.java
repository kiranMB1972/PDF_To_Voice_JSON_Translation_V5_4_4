/* V5.0.2 - NEW separate Camel microservice: the long-job lane. It is not part of any existing service or button. */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-lane (port 8102) - schedules BIG-PDF background jobs (page loading, OCR) for the main application: one at a time, retried, handed back when it fails. */
@SpringBootApplication
public class LaneServiceApplication {
    public static void main(String[] args) { SpringApplication.run(LaneServiceApplication.class, args); }
}

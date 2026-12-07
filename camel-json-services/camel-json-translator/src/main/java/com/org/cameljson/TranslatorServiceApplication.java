/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-translator (port 8099) - translates pages through the language hub (8097) for the two JSON buttons, several pages at once. */
@SpringBootApplication
public class TranslatorServiceApplication {
    public static void main(String[] args) { SpringApplication.run(TranslatorServiceApplication.class, args); }
}

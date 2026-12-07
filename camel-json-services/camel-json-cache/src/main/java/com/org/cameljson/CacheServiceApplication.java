/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-cache (port 8101) - translated pages kept in memory for "Translate JSON & speak" and "Translate all pages in background". */
@SpringBootApplication
public class CacheServiceApplication {
    public static void main(String[] args) { SpringApplication.run(CacheServiceApplication.class, args); }
}

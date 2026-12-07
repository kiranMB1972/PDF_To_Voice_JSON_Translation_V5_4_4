/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-gateway (port 8098) - the entry of the Camel JSON services. The main application (8089) forwards /api/v1/feed/** here;
 *  only the buttons "Translate JSON & speak" and "Translate all pages in background" use it. */
@SpringBootApplication
public class GatewayServiceApplication {
    public static void main(String[] args) { SpringApplication.run(GatewayServiceApplication.class, args); }
}

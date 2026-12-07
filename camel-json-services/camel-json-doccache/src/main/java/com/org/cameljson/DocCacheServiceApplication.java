/* V5.0.2 - NEW separate Camel microservice: the document page cache. It is not part of any existing service or button. */
package com.org.cameljson;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** camel-json-doccache (port 8103) - the readable pages of documents already analysed, kept on the local disk (not in memory), cleared when it stops. */
@SpringBootApplication
public class DocCacheServiceApplication {
    public static void main(String[] args) { SpringApplication.run(DocCacheServiceApplication.class, args); }
}

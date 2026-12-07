package com.org.coastal;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Coastal Language microservice: Tulu, Sanskrit, Konkani, Arabic, Persian for the PDF / file to voice application. */
@SpringBootApplication
public class CoastalServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(CoastalServiceApplication.class, args);
    }
}

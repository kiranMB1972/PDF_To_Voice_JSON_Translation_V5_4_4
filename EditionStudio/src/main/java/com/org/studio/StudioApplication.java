package com.org.studio;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** PDF Voice Edition Studio - the ADMIN application. Creates client editions (plug-and-play ZIPs). Never shipped to clients. */
@SpringBootApplication
public class StudioApplication {
    public static void main(String[] args) { SpringApplication.run(StudioApplication.class, args); }
}

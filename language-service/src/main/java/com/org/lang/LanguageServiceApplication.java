package com.org.lang;

import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.ocr.TesseractOcr;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

/** Language Service: dictionaries for ten languages, spell check, OCR (Tesseract) and AI proofreading (Spring AI), as a stateless worker that can be scaled out. */
@SpringBootApplication
public class LanguageServiceApplication {

    public static void main(String[] args) { SpringApplication.run(LanguageServiceApplication.class, args); }

    @Bean
    TesseractOcr tesseract(@Value("${lang.ocr.binary:tesseract}") String binary, @Value("${lang.ocr.timeout-seconds:90}") int timeout) { return new TesseractOcr(binary, timeout); }

    /** Loads all dictionaries in the background right after start-up, so the first request is not slow. */
    @Bean
    ApplicationRunner warmUp(DictionaryRegistry registry) { return args -> registry.preloadAll(); }
}

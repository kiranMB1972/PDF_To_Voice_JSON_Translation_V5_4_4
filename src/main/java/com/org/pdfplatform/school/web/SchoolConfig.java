package com.org.pdfplatform.school.web;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class SchoolConfig implements WebMvcConfigurer {

    private final SchoolAuthInterceptor interceptor;

    public SchoolConfig(SchoolAuthInterceptor interceptor) {
        this.interceptor = interceptor;
    }

    @Bean
    public static PasswordEncoder schoolPasswordEncoder() {   // static: SchoolDb needs the encoder while SchoolConfig itself waits for the interceptor that needs SchoolDb (a cycle otherwise)
        return new BCryptPasswordEncoder();
    }

    /** The children's address: /student (and /student/) opens the student-friendly screen. */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addRedirectViewController("/student", "/student/index.html");
        registry.addRedirectViewController("/student/", "/student/index.html");
        registry.addRedirectViewController("/workbench", "/workbench/index.html");
        registry.addRedirectViewController("/workbench/", "/workbench/index.html");
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(interceptor).addPathPatterns("/school/api/**", "/school/files/**");
    }
}

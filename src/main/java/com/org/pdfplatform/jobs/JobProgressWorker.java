package com.org.pdfplatform.jobs;

import java.util.function.Consumer;

/** A job that reports partial results while it runs (the page polls them), e.g. translating a whole PDF page group by page group. */
@FunctionalInterface
public interface JobProgressWorker {

    Object run(String fileName, byte[] data, Consumer<Object> progress) throws Exception;
}

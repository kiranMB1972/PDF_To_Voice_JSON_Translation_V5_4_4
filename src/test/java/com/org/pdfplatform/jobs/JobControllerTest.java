package com.org.pdfplatform.jobs;

import com.org.pdfplatform.exception.GlobalExceptionHandlerModel;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.file.Files;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class JobControllerTest {

    MockMvc mvc;
    JobService service;
    final List<JobMessage> sent = new ArrayList<>();
    RabbitJobQueue rabbitQueue;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() throws Exception {
        JobQueue local = new JobQueue() {
            @Override public String name() { return "local"; }
            @Override public void publish(JobMessage m) { sent.add(m); }
        };
        service = new JobService(new JobStore(50), null, local, (name, data) -> "DOC-" + name,
                t -> new JobError("INVALID_PDF", t.getMessage(), "Choose a real PDF"), Files.createTempDirectory("jobs-ctl"), Clock.systemUTC(), Duration.ofHours(1));
        ObjectProvider<RabbitJobQueue> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        JobsProperties props = new JobsProperties();
        mvc = MockMvcBuilders.standaloneSetup(new JobController(service, props, provider)).setControllerAdvice(new GlobalExceptionHandlerModel()).build();
    }

    @Test
    void postReturns202WithAJobIdAndTheQueueNameAtOnce() throws Exception {
        mvc.perform(multipart("/api/v1/jobs/analyze").file(new MockMultipartFile("file", "book.pdf", "application/pdf", "%PDF-1.7".getBytes())))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.jobId").isNotEmpty())
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andExpect(jsonPath("$.queue").value("local"))
                .andExpect(jsonPath("$.fileName").value("book.pdf"));
    }

    @Test
    void aMissingOrEmptyFileIsRefusedWithTheVisualMissingFileGuide() throws Exception {
        mvc.perform(multipart("/api/v1/jobs/analyze").file(new MockMultipartFile("file", "x.pdf", "application/pdf", new byte[0])))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_FILE"))
                .andExpect(jsonPath("$.guide.code").value("MISSING_FILE"));
    }

    @Test
    void pollingShowsQueuedThenDoneWithTheResult() throws Exception {
        String id = service.submit(JobService.TYPE_ANALYZE_PDF, "book.pdf", new byte[]{1}).getId();
        mvc.perform(get("/api/v1/jobs/" + id)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("QUEUED")).andExpect(jsonPath("$.result").doesNotExist());
        service.process(sent.get(0));
        mvc.perform(get("/api/v1/jobs/" + id)).andExpect(jsonPath("$.status").value("DONE")).andExpect(jsonPath("$.result").value("DOC-book.pdf"));
    }

    @Test
    void aFailedJobCarriesCodeMessageGuidanceAndTheGuide() throws Exception {
        JobService failing = new JobService(new JobStore(50), null, new JobQueue() {
            @Override public String name() { return "local"; }
            @Override public void publish(JobMessage m) { sent.add(m); }
        }, (name, data) -> { throw new IllegalStateException("not a PDF"); }, t -> new JobError("INVALID_PDF", t.getMessage(), "Choose a real PDF"),
                Files.createTempDirectory("jobs-ctl2"), Clock.systemUTC(), Duration.ofHours(1));
        String id = failing.submit(JobService.TYPE_ANALYZE_PDF, "bad.pdf", new byte[]{1}).getId();
        failing.process(sent.get(sent.size() - 1));
        @SuppressWarnings("unchecked")
        ObjectProvider<RabbitJobQueue> provider = mock(ObjectProvider.class);
        MockMvc m = MockMvcBuilders.standaloneSetup(new JobController(failing, new JobsProperties(), provider)).setControllerAdvice(new GlobalExceptionHandlerModel()).build();
        m.perform(get("/api/v1/jobs/" + id)).andExpect(jsonPath("$.status").value("FAILED")).andExpect(jsonPath("$.error.code").value("INVALID_PDF"))
                .andExpect(jsonPath("$.error.message").value("not a PDF")).andExpect(jsonPath("$.error.guide.steps").isNotEmpty());
    }

    @Test
    void anUnknownJobIsA404WithAGuideInsteadOfAnException() throws Exception {
        mvc.perform(get("/api/v1/jobs/does-not-exist")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void infoTellsThePageWhenToUseABackgroundJobAndThatRabbitMqIsOff() throws Exception {
        mvc.perform(get("/api/v1/jobs/info")).andExpect(status().isOk())
                .andExpect(jsonPath("$.asyncThresholdMb").value(8))
                .andExpect(jsonPath("$.rabbitmqEnabled").value(false))
                .andExpect(jsonPath("$.rabbitmqConnected").value(false))
                .andExpect(jsonPath("$.queue").value("local"))
                .andExpect(content().string(containsString("jobsKept")));
    }
}

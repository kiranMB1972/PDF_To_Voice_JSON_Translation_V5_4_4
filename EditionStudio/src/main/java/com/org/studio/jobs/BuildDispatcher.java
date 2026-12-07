package com.org.studio.jobs;

/** Hands a build to a worker. Two implementations: in-process (default) and RabbitMQ (studio.queue=rabbit) - the rest of the app does not know which one runs. */
public interface BuildDispatcher { void dispatch(long buildId); }

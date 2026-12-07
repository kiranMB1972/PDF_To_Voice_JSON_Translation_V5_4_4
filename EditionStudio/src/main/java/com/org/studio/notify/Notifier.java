package com.org.studio.notify;

/** Tells the admin (and later the client) that a build finished. Notices must NEVER break a build. */
public interface Notifier { void send(String to, String phone, String subject, String text); }

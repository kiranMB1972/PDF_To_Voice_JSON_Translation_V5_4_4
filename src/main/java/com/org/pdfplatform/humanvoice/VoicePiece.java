package com.org.pdfplatform.humanvoice;

/** V5.3.1 - one sentence of a planned text: what to say, speed and pitch multipliers, and the breath (ms) after it. */
public record VoicePiece(String text, double rateMul, double pitchMul, int pauseMs) { }

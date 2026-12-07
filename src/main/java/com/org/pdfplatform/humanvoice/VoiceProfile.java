package com.org.pdfplatform.humanvoice;

import java.util.List;

/** V5.3.1 - how one language is read: speed, pitch (1.0 = the voice's own natural pitch), pause between sentences in ms, expressiveness 0-2, and the Edge "Natural" voices to prefer (best first). */
public record VoiceProfile(String lang, String gender, double rate, double pitch, int gap, double expressive, List<String> preferred) { }

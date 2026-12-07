package com.org.coastal.core;

import java.util.List;

/** One language this service adds. Voices: STRICTLY Indian-accent Edge Natural voices (kn-IN, hi-IN, mr-IN, ur-IN) - never a Gulf, Iranian or other foreign accent. */
public record CoastalLanguage(String code, String englishName, String nativeName, boolean rtl, String defaultScript, List<String> scripts,
                              List<VoiceOption> voices, List<String> engineOrder, String note) {

    /** script = which script the text must be in for this voice (deva / knda / arab). approximate = the voice is the closest Indian voice, not a native one. */
    public record VoiceOption(String script, String locale, String label, boolean approximate) { }
}

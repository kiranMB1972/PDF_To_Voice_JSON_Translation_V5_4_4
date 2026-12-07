package com.org.coastal.core;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ArabicScriptDetectorTest {

    // Arabic: "Arabic is a beautiful language in the world" (kaf/yeh/teh marbuta are the Arabic forms)
    private static final String ARABIC = "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645";
    // Persian: "this is a book that is written for children" (Persian keheh and farsi yeh, "ke", "in", "ast", "baraye")
    private static final String PERSIAN = "\u0627\u06CC\u0646 \u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A";
    // Urdu: "this is a book which is written for children" (heh goal, bari yeh, noon ghunna)
    private static final String URDU = "\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2";

    @Test
    void arabicIsArabic() { assertEquals("ar", ArabicScriptDetector.detect(ARABIC).language()); }

    @Test
    void persianIsPersian() { assertEquals("fa", ArabicScriptDetector.detect(PERSIAN).language()); }

    @Test
    void urduStaysUrdu() { assertEquals("ur", ArabicScriptDetector.detect(URDU).language()); }

    @Test
    void tooLittleTextIsUnknown() { assertEquals("unknown", ArabicScriptDetector.detect("\u0627\u0644").language()); }
}

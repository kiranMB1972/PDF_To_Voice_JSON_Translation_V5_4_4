package com.org.pdfplatform.arebhashe;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ArebhasheGlossaryControllerTest {

    @Test
    void parsesLinesSkipsCommentsAndPutsLongestFirst() {
        List<String[]> e = ArebhasheGlossaryController.parse("# comment\n! also\nab = X\n\nabc=Y\nbad line\n = empty\n");
        assertEquals(2, e.size());
        assertEquals("abc", e.get(0)[0]);
        assertEquals("Y", e.get(0)[1]);
        assertEquals("ab", e.get(1)[0]);
    }

    @Test
    void missingFileGivesEmptyList() {
        ArebhasheGlossaryController c = new ArebhasheGlossaryController("config/does-not-exist-arebhashe.properties");
        assertEquals(0, c.glossary().get("count"));
    }
}

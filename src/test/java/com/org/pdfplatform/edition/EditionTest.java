package com.org.pdfplatform.edition;

import com.org.pdfplatform.pdf.FamilyFilter;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4.4.4.2 - the edition (which Audience modes a runnable offers) and the family-friendly filter. */
class EditionTest {

    @Test
    void schoolEditionWithoutAdultsAlwaysFiltersOnTheServer() {
        EditionConfig school = new EditionConfig("school", "students", "students", false, "warm,mother", "mother", "no-such-file.txt");
        assertTrue(school.forceFilter(), "no Adults mode = the filter cannot be switched off");
        assertEquals(List.of("students"), school.audiences());
        assertEquals("mother", school.defaultStyle());
    }

    @Test
    void generalEditionKeepsEveryModeAndLeavesTheFilterToThePage() {
        EditionConfig general = new EditionConfig("general", "students,elders,youth,adults", "students", false, "", "", "no-such-file.txt");
        /* V5.2.2 SCHOOL EDITION: was assertFalse(general.forceFilter()); assertEquals(4, general.audiences().size()); */
        assertTrue(general.forceFilter(), "school edition: the server filter is always on, even if the properties name the private-edition mode");
        assertEquals(List.of("students", "elders", "youth"), general.audiences());
    }

    @Test
    void defaultAudienceMustBeOneOfTheEditionsModes() {
        EditionConfig e = new EditionConfig("elders", "elders", "adults", false, "", "", "no-such-file.txt");
        assertEquals("elders", e.defaultAudience());
    }

    @Test
    void filterBlocksStrongWordsAndTwoWeakWordsButNotInnocentScience() {
        FamilyFilter f = new FamilyFilter(List.of("# comment", "ಕೆಟ್ಟ"));
        assertFalse(f.blocks("Photosynthesis helps plants grow."));
        assertFalse(f.blocks("Sexual reproduction in flowers."));
        assertFalse(f.blocks("chicken breast curry, 2 cups"));
        assertTrue(f.blocks("an erotic story"));
        assertTrue(f.blocks("sex, lust and moaning"));
        assertTrue(f.blocks("ಇದು ಕೆಟ್ಟ ಪದ"), "a word of the school's own list, in Kannada");
    }
}

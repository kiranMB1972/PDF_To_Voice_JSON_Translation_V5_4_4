package com.org.pdfplatform.school.service;

import com.org.pdfplatform.school.model.Role;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SchoolSeedTest {

    @Test
    void parsesAnAdminAndChildren() {
        List<String> problems = new ArrayList<>();
        var list = SchoolSeed.parse("kiran|ADMIN|Administrator Kiran||admin-pass-1;std1|STUDENT|Student One|5|child-pass-1; std2|student|Student Two|6|child-pass-1 ;", problems);
        assertTrue(problems.isEmpty(), problems.toString());
        assertEquals(3, list.size());
        assertEquals("kiran", list.get(0).username());
        assertEquals(Role.ADMIN, list.get(0).role());
        assertNull(list.get(0).classLevel());
        assertEquals("admin-pass-1", list.get(0).password());
        assertEquals(Role.STUDENT, list.get(2).role());          // role is case-insensitive
        assertEquals(6, list.get(2).classLevel());
    }

    @Test
    void aBadEntryIsReportedAndSkippedNeverFatal() {
        List<String> problems = new ArrayList<>();
        var list = SchoolSeed.parse("ok1|STUDENT|A|3|secret1;x|ADMIN|A||secret1;bad|PRINCIPAL|A||secret1;kid|STUDENT|A|11|secret1;kid2|STUDENT|A|abc|secret1;kid3|STUDENT|A|4|12345;short", problems);
        assertEquals(1, list.size());
        assertEquals("ok1", list.get(0).username());
        assertEquals(6, problems.size(), problems.toString());
    }

    @Test
    void emptySettingGivesNothing() {
        assertTrue(SchoolSeed.parse(null, null).isEmpty());
        assertTrue(SchoolSeed.parse("   ", new ArrayList<>()).isEmpty());
    }

    @Test
    void aPasswordMayContainSpecialCharacters() {
        var list = SchoolSeed.parse("kiran|ADMIN|K||p@ss#w0rd!", null);
        assertEquals("p@ss#w0rd!", list.get(0).password());
    }
}

package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4.4.4.2 - old Indian fonts that type keyboard characters are junk, not English; real English, code, French and Spanish are not. */
class LegacyAsciiFontTest {

    private static final String OLD_FONT_HINDI = "àñVmdZm `h nmR²>` nwñVH$ EZ gr E\\$-2005 Ûmam gwPmE JE _yë`m| H$mo Ü`mZ _| aIH$a, H$Zm©Q>H$ nmR²>` nwñVH$ "
            + "gmogmBQ>r H$s Amoa go V¡`ma H$s JB© h¡ & amð´>r` nmR²>`M`m© H$s ê$naoIm - 2005 gwPmVr h¡ {H$ ~ÀMm| Ho$ ñHy$br OrdZ H$mo ~mha";

    @Test
    void oldFontHindiIsJunkAndNeverReadAsEnglish() {
        assertTrue(LegacyAsciiFont.looksLegacy(OLD_FONT_HINDI));
        assertTrue(TextQuality.assess(OLD_FONT_HINDI).garbled());
    }

    @Test
    void realTextIsNotJunk() {
        assertFalse(LegacyAsciiFont.looksLegacy("The fishermen of the coast go to sea before the sun rises. Children learn to read, write and speak "
                + "in many languages. In 2026-2027 the School Education Department printed 104 pages. McDonald, JavaScript and iPhone are names."));
        assertFalse(LegacyAsciiFont.looksLegacy("public static void main(String[] args) { int max_value = 10; if (a > b) { System.out.println(x); } } "
                + "myVariable getValue() setName() user_name $price"));
        assertFalse(LegacyAsciiFont.looksLegacy("Los niños aprenden a leer y escribir. ¿Dónde está la biblioteca? ¡Qué día tan bonito! El señor está aquí hoy."));
        assertFalse(LegacyAsciiFont.looksLegacy("Les enfants apprennent à lire et à écrire. Où est la bibliothèque? Ça va très bien, merci beaucoup."));
    }
}

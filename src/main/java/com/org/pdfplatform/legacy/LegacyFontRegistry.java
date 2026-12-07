package com.org.pdfplatform.legacy;

import java.util.List;
import java.util.Locale;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;

/**
 * V5.3.3.1 - the old (non-Unicode) Indian fonts, by the NAME of the font that the PDF carries (e.g. "IDEFPX+Nudi01e", "Shree-Dev-0714", "Bamini", "ML-TTKarthika").
 * Before this version the reader only looked at the extracted characters and guessed; a font with a known name now tells EXACTLY what the text layer is:
 * <ul>
 *   <li>Kannada script (Kannada, Tulu, Konkani, Arebhashe, Sanskrit in Kannada letters): Nudi / Baraha - CONVERTED to Unicode Kannada ({@link NudiConverter});</li>
 *   <li>Devanagari (Hindi, Marathi, Sanskrit, Konkani in Devanagari): Shree-Dev - CONVERTED page by page ({@link ShreeDevConverter}, since V5.3.1);
 *       Kruti Dev, DevLys, Chanakya, Walkman ... - read by picture in Hindi + Marathi;</li>
 *   <li>Tamil, Telugu, Malayalam, Odia, Urdu / Arabic / Persian legacy fonts - read by picture (OCR) in their OWN language
 *       (before: the OCR language was "" for such pages, the screen fell back to Kannada, and a Tamil page was OCR'd as Kannada).</li>
 * </ul>
 * Only fonts that are known to be NON-Unicode are listed. Unicode fonts of the same families (Nirmala UI, Noto, Tunga, Latha, Gautami, Kartika, Mangal,
 * Pothana2000, Vemana2000 ...) are never matched. Pure Java, no state.
 */
public final class LegacyFontRegistry {

    /** @param family short name for logs and messages  @param ocrLang Tesseract language(s) for reading the page by picture  @param converter null = no converter, read by picture
     *  @param junkWhenNotConverted true = text in this font that was not converted is never shown or read (it goes to "Read N pages by picture") */
    public record Family(String family, String language, String ocrLang, UnaryOperator<String> converter, boolean junkWhenNotConverted) {
        public boolean convertible() {
            return converter != null;
        }
    }

    private record Rule(Pattern name, Family family) { }

    private static final List<Rule> RULES = List.of(
            // Kannada script - converted
            rule("^(nudi|baraha|brh ?kan|brhkan|kgp|kedage-n|nudi akshara|nudiparijatha|sirigannada)", "Nudi/Baraha", "Kannada", "kan", NudiConverter::convert, true),
            rule("^(shree-?kan|shreekan)", "Shree-Kan", "Kannada", "kan", null, true),
            // Devanagari - Shree-Dev converted, the others by picture
            // Shree-Dev pages keep the V5.3.1 page converter (PdfReaderModel); the font name only gives the OCR language
            rule("^(shree-?dev|shreedev|shree ?dev)", "Shree-Dev", "Hindi/Marathi/Sanskrit", "hin+mar", null, false),
            rule("^(kruti ?dev|krutidev|devlys|dev ?lys|chanakya|walkman-?chanakya|kundli|shusha|akruti ?dev|dv-?tt|dvb-?tt|dvw-?tt|"
                    + "sanskrit ?99|marathi-?(tirkas|saral|kanak)|yogesh|shivaji)", "Kruti Dev type", "Hindi/Marathi", "hin+mar", null, true),
            // Tamil
            rule("^(tam-|tab-|tscu|tsc-|bamini|vanavil|shree-?tam|sun ?tommy|kalaham|amudham|elango|tm-?tt|tmw-?tt|kavipriya|mylai|vikatan|"
                    + "baamini|tamil ?bible)", "Tamil legacy", "Tamil", "tam", null, true),
            // Telugu
            rule("^(shree-?tel|anu ?(telugu|script)|eenadu|hemalatha|tl-?tt|tlw-?tt|telugu ?vijayam|sree ?lipi ?tel|tel-tt)",
                    "Telugu legacy", "Telugu", "tel", null, true),
            // Malayalam
            rule("^(ml-?tt|mlw-?tt|mlb-?tt|manorama|shree-?mal|revathi|matweb|ml ?karthika)", "Malayalam legacy", "Malayalam", "mal", null, true),
            // Odia
            rule("^(akruti ?ori|or-?tt|orw-?tt|shree-?ori)", "Odia legacy", "Odia", "ori", null, true),
            // Urdu / Arabic / Persian legacy (InPage exports, old Mac fonts)
            rule("^(inpage|al-?qalam|faiz ?lahori|kpq)",
                    "Arabic-script legacy", "Urdu/Arabic/Persian", "urd+ara+fas", null, true));

    private static Rule rule(String regex, String family, String language, String ocr, UnaryOperator<String> converter, boolean junk) {
        return new Rule(Pattern.compile(regex), new Family(family, language, ocr, converter, junk));
    }

    private LegacyFontRegistry() { }

    /** The family of a PDF font name, or null for a normal (Unicode / Latin) font. The subset prefix "ABCDEF+" and style suffixes are ignored. */
    public static Family find(String pdfFontName) {
        String n = clean(pdfFontName);
        if (n.isEmpty() || n.contains("uni")) {
            return null;                    // V5.3.3.2: "NudiUni01e", "... Unicode" are UNICODE fonts of the same families - their text is already right, never converted
        }
        for (Rule r : RULES) {
            if (r.name().matcher(n).find()) {
                return r.family();
            }
        }
        return null;
    }

    static String clean(String pdfFontName) {
        if (pdfFontName == null) {
            return "";
        }
        String n = pdfFontName.trim();
        int plus = n.indexOf('+');
        if (plus == 6) {
            n = n.substring(plus + 1);                                       // "IDEFPX+Nudi01k" -> "Nudi01k"
        }
        return n.toLowerCase(Locale.ROOT).replace('_', '-');
    }
}

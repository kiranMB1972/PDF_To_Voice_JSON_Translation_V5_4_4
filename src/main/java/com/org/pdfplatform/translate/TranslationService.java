package com.org.pdfplatform.translate;

import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.RequestRejectedException;
import com.org.pdfplatform.exception.TranslationUnavailableException;
import com.org.pdfplatform.model.AppLanguage;
import com.org.pdfplatform.model.RegionalAccent;
import com.org.pdfplatform.translate.PromptBuilder.Mode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Server-side translation with the LOCAL Ollama model - used only for the "Orate" and "Teach" modes (they need a language
 * model). The normal "Translate" mode does not come here: the page translates in the browser with Microsoft Edge's own free,
 * on-device Translator API (static/js/edge-translate.js). No web translation service is called from this server.
 * Honest by design: if the model does not answer in the target language this throws (the page then reads the ORIGINAL text).
 */
@Service
public class TranslationService {

    public record Result(String text, String engine, int chunks, boolean sameLanguage, String sourceLanguage) { }

    private final OllamaClient ollama;
    private final PromptBuilder prompts;
    private final int maxTextChars;

    @Autowired
    public TranslationService(OllamaClient ollama, PromptBuilder prompts,
                              @Value("${translate.max-text-chars:60000}") int maxTextChars) {
        this.ollama = ollama;
        this.prompts = prompts;
        this.maxTextChars = maxTextChars;
    }

    public Result translate(String text, AppLanguage target, RegionalAccent accent, Mode mode, String sourceCodeOrNull) {
        if (text == null || text.isBlank()) {
            throw new RequestRejectedException(ErrorCodeModel.EMPTY_TEXT, "There is no text to translate",
                    "This page has no readable text (picture or scan).");
        }
        if (text.length() > maxTextChars) {
            throw new RequestRejectedException(ErrorCodeModel.TEXT_TOO_LONG,
                    "The text is " + text.length() + " characters (limit " + maxTextChars + ")",
                    "Translate one page at a time.");
        }
        String source = (sourceCodeOrNull == null || sourceCodeOrNull.isBlank()) ? ScriptDetector.detect(text) : sourceCodeOrNull;
        AppLanguage sourceLang = AppLanguage.find(source).orElse(null);        // null = a language that is not in the list
        if (sourceLang == target) {
            return new Result(text, "none", 0, true, source);
        }
        return viaOllama(text, target, accent, mode, source, sourceLang);
    }

    private Result viaOllama(String text, AppLanguage target, RegionalAccent accent, Mode mode, String source, AppLanguage sourceLang) {
        String sourceName = sourceLang == null ? "the original language of the text" : sourceLang.getEnglishName();
        List<String> chunks = chunk(text, 1800);
        List<String> out = new ArrayList<>(chunks.size());
        for (String c : chunks) {
            String raw = ollama.generate(prompts.build(c, target, accent == null ? RegionalAccent.STANDARD : accent,
                    mode == null ? Mode.TRANSLATE : mode, sourceName));
            out.add(prompts.clean(raw));
        }
        String joined = String.join("\n\n", out);
        if (!ScriptDetector.outputMatchesTarget(text, joined, target.getCode())) {
            throw new TranslationUnavailableException("The local model " + ollama.getModel() + " did not return " + target.getEnglishName()
                    + " text (it answered in another language or repeated the original)",
                    "A larger model translates these languages better (ollama pull llama3.1:70b / qwen2.5:14b). Or switch the Mode to Translate to use Microsoft Edge's free built-in translator.", null);
        }
        return new Result(joined, "ollama:" + ollama.getModel(), chunks.size(), false, source);
    }

    /** Splits at blank lines, then sentence ends, so no chunk is bigger than max and no sentence is cut mid-way. */
    static List<String> chunk(String text, int max) {
        List<String> chunks = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String para : text.split("\\n\\s*\\n")) {
            String p = para.strip();
            if (p.isEmpty()) {
                continue;
            }
            if (p.length() > max) {
                flush(chunks, cur);
                String[] sentences = p.split("(?<=[.!?\\u0964\\u0965\\u06D4\\u061F])\\s+");
                for (String s : sentences) {
                    while (s.length() > max) {                        // a "sentence" with no punctuation at all
                        int cut = s.lastIndexOf(' ', max);
                        if (cut < max / 3) {
                            cut = max;
                        }
                        append(chunks, cur, s.substring(0, cut), max);
                        s = s.substring(cut).strip();
                    }
                    append(chunks, cur, s, max);
                }
            } else {
                append(chunks, cur, p, max);
            }
        }
        flush(chunks, cur);
        return chunks.isEmpty() ? List.of(text.strip()) : chunks;
    }

    private static void append(List<String> chunks, StringBuilder cur, String piece, int max) {
        if (piece.isEmpty()) {
            return;
        }
        if (cur.length() > 0 && cur.length() + 2 + piece.length() > max) {
            flush(chunks, cur);
        }
        if (cur.length() > 0) {
            cur.append("\n\n");
        }
        cur.append(piece);
    }

    private static void flush(List<String> chunks, StringBuilder cur) {
        if (cur.length() > 0) {
            chunks.add(cur.toString());
            cur.setLength(0);
        }
    }
}

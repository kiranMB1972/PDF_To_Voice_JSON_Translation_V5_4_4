package com.org.pdfplatform.school.service;

import com.org.pdfplatform.school.model.Role;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Logins that are created on the first School start (so the cloud database always holds a working Admin and a few children).
 * Format of the setting school.seed.users (also the environment variable SCHOOL_SEED_USERS), entries separated by ";":
 * <pre>username|ROLE|Full name|class|password</pre>
 * ROLE is ADMIN or STUDENT; class is 1 to 10 for a student (leave empty for the admin). The passwords are never stored - only their BCrypt hash.
 * The real values live in config/school-seed.properties, which is in .gitignore, so they never reach GitHub.
 */
public final class SchoolSeed {

    public record Entry(String username, Role role, String fullName, Integer classLevel, String password) { }

    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9._-]{3,40}");

    private SchoolSeed() { }

    /** Good entries are returned; a bad one is skipped and described in {@code problems} (it never stops the start-up). */
    public static List<Entry> parse(String text, List<String> problems) {
        List<Entry> out = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return out;
        }
        int n = 0;
        for (String raw : text.split(";")) {
            String item = raw.strip();
            if (item.isEmpty()) {
                continue;
            }
            n++;
            String[] p = item.split("\\|", -1);
            try {
                if (p.length < 5) {
                    throw new IllegalArgumentException("need username|ROLE|Full name|class|password");
                }
                String user = p[0].strip();
                if (!USERNAME.matcher(user).matches()) {
                    throw new IllegalArgumentException("user name must be 3-40 letters, digits, dot, dash or underscore");
                }
                Role role = Role.valueOf(p[1].strip().toUpperCase());
                String name = p[2].strip().isEmpty() ? user : p[2].strip();
                Integer cls = null;
                if (role == Role.STUDENT) {
                    cls = Integer.valueOf(p[3].strip());
                    if (cls < 1 || cls > 10) {
                        throw new IllegalArgumentException("class must be 1 to 10");
                    }
                }
                String pw = p[4];
                if (pw.length() < 6) {
                    throw new IllegalArgumentException("password needs at least 6 characters");
                }
                out.add(new Entry(user, role, name, cls, pw));
            } catch (IllegalArgumentException e) {
                if (problems != null) {
                    problems.add("seed entry " + n + ": " + e.getMessage());
                }
            }
        }
        return out;
    }
}

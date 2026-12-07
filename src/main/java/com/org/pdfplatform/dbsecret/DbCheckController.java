package com.org.pdfplatform.dbsecret;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** V5.2.5 - NEW. GET /api/v1/dbcheck : where the School database password was looked for and where it came from (never the password itself). */
@RestController
public class DbCheckController {

    @GetMapping("/api/v1/dbcheck")
    public Map<String, Object> check() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("passwordFrom", DbSecretLocator.source().isBlank() ? "nowhere - run Set_School_DB_Password.bat once" : DbSecretLocator.source());
        out.put("looked", DbSecretLocator.report());
        out.put("fix", "Double-click Set_School_DB_Password.bat, paste the Aiven password (it is not shown), then restart with Application_run.bat.");
        return out;
    }
}

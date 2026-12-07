# Security Summary

**Reviewed Files**: 42
**Issues Resolved**: 16

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Credentials & Session Handling | `src/utils/securityUtils.ts`, `src/data/initialData.ts`, `src/context/DataContext.tsx` | 1 | Hardcoded rescue passwords, plaintext comparisons, non-cryptographic hash fallbacks, and persistent browser storage session tokens allowed local admin bypasses. | Critical | Fixed | Removed hardcoded credentials and client rescue hashes, switched admin state to in-memory tokens plus HttpOnly server cookies, and enforced server verification on login and password changes. |
| Server Secret Storage & Rate Limiting | `server/routes/studioDataRoutes.ts`, `public/api/studio-data.php` | 14 | Signing keys were persisted inside the workspace and default admin hashes allowed unlimited brute-force attempts without first-run setup gating. | Critical | Fixed | Moved signing secrets to memory or `process.env`, upgraded password hashing to `scrypt`/`bcrypt`, added per-IP lockout rate limiting, and introduced a one-time first-run admin claim flow (`bootstrap-status` / `bootstrap-claim`). |
| Admin Upload Authorization | `public/api/upload.php`, `src/services/lwsUploadService.ts` | 1 | The PHP upload handler trusted loose origin headers and skipped strict admin session signature verification, while target upload folders lacked script execution blocks. | Critical | Fixed | Added mandatory HMAC-verified admin session checks, tightened CORS to `https://ozibd.net`, validated actual MIME/image headers via `finfo`/`getimagesize`, and wrote `.htaccess` rules disabling script and SVG execution in `/uploads`. |
| Unauthenticated LWS Pack ZIP Route | `server.ts`, `src/components/admin/AdminHeader.tsx` | 64 | Anyone could trigger on-demand server ZIP generation of `dist/` via `/api/lws-pack/download`. | High | Fixed | Required `isAdminAuthorized(req)` before generating or serving the ZIP and updated the admin header to send session credentials. |
| Payment Price Manipulation & Redirects | `server/routes/paystackRoutes.ts`, `server/services/paystackServerService.ts`, `public/api/paystack.php` | 255 | Checkout could accept client-supplied prices or untrusted `callbackUrl` targets and trusted unauthenticated UID parameters or client metadata during verification. | Critical | Fixed | Enforced server-side authoritative catalog/coin pricing, rejected free/zero-price artbooks on paid checkout, restricted `callback_url` to matching origin hosts, verified Firebase ID Bearer tokens on user routes, and bound Paystack verification strictly to signed metadata. |
| Client-Side Purchase Bypass | `src/context/DataContext.tsx`, `src/services/firebaseService.ts` | 1645 | Clients could write completed `artbook_purchases` directly to Firestore and rely on an offline verification fallback returning authorized access. | Critical | Fixed | Removed client Firestore purchase writes, removed the offline bypass in `verifyArtbookPurchaseInFirestore`, and routed verification exclusively through `/api/paystack/verify` and admin-written records. |
| Unauthenticated PII Lookup | `server/routes/paystackRoutes.ts`, `public/api/paystack.php` | 529 | Unauthenticated email queries returned full phone numbers and transaction records without rate limiting. | High | Fixed | Required matching signed-in Firebase Bearer email when querying by email, redacted sensitive fields when unauthenticated, and added per-IP rate limiting. |
| Open Firestore Collections & Spoofed Claims | `firestore.rules` | 15 | Several collections (`_health`, `artbook_purchases`, `artbook_downloads`, `creator_submissions`) accepted open writes, admin checks accepted unverified email strings and client claims, and global default-deny was absent. | Critical | Fixed | Added global default-deny catch-all, required `email_verified == true` for email-based role/ownership checks, removed custom-claim shortcuts, locked `artbook_purchases` writes to server/admin, enforced `isValidId` and field schema blueprints, and separated `get` vs `list` rules. |
| Unverified Client Health & Admin UI Bypass | `src/components/admin/AdminLoginPage.tsx`, `src/components/admin/AdminPasswordModal.tsx`, `src/services/firebaseService.ts` | 1 | Admin UI exposed default credentials, a reset-to-default-password button, and a lockout bypass; health checks performed anonymous Firestore writes. | High | Fixed | Removed default credential hints, reset buttons, and lockout bypasses; switched Firestore connection checks to read-only `getDoc` and gated password modals strictly behind active authenticated admin sessions. |
| Reflected XSS & Open Redirects in Share Cards | `public/share.php`, `server.ts`, `vite.config.ts` | 100 | Query parameters (`title`, `desc`, `author`, `cover`) and `HTTP_HOST` were interpolated without complete escaping or scheme filtering. | High | Fixed | Added `escapeHtml`/`htmlspecialchars(..., ENT_QUOTES, 'UTF-8')`, restricted `cover` to safe HTTP(S) or root-relative paths, validated `HTTP_HOST`, and added `X-Content-Type-Options: nosniff`. |
| Unsafe Image/Link URI Schemes | `src/utils/imageUtils.ts`, `src/components/landing/NovelContentRenderer.tsx`, `src/components/admin/AdminSubmissionsManager.tsx`, `src/components/admin/AdminModerationManager.tsx`, `src/components/admin/AdminAdsManager.tsx`, `src/components/artists/PaidPurchaseModal.tsx`, `src/components/admin/AdminVersionManager.tsx` | 8 | Links and markdown images accepted `javascript:` or `data:image/svg+xml` payloads. | High | Fixed | Added `sanitizeSafeHttpUrl`, blocked non-raster `data:` URIs (`svg+xml`, HTML), and applied URL sanitization across admin panels, purchase modals, APK download links, and novel markdown rendering. |
| Vulnerable Runtime & Build Dependencies | `package.json` | 14 | `express` (`4.21.2`) and `vite` (`6.2.3`) pulled dependencies with known critical/high advisories (`proxy-addr`, `body-parser`, `qs`, Vite middleware issues). | High | Fixed | Upgraded `express` to `5.3.0`, `@types/express` to `5.0.6`, `vite` to `6.4.6`, `@google/genai` to `3.7.0`, and `firebase` to `13.4.0`. |
| Server-Side Environment Configuration | `.env.example`, `server/routes/studioDataRoutes.ts` | 17 | Admin passcode and Paystack secrets lacked clean setup defaults in `.env.example` or required manual deployment steps. | Medium | Needs Follow-Up | Declared `ADMIN_PASSCODE`, `STUDIO_SESSION_SECRET`, and `PAYSTACK_SECRET_KEY` in `.env.example`; set strong values in the deployment environment and upload updated PHP/htaccess files to LWS. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| First-Run Admin Setup | `server/routes/studioDataRoutes.ts`, `src/components/admin/AdminLoginPage.tsx` | Preview deployments stay accessible via a one-time setup form (`bootstrap-claim`) when no passcode or `ADMIN_PASSCODE` is set, instead of using hardcoded defaults. |
| Durable Subscription & Purchase Ledger | `server/services/subscriptionService.ts` | Payment-verified artbook purchases and 30-day work subscriptions persist atomically to disk when Firestore Admin credentials are unavailable. |
| Firestore Rules Validation | `firestore.rules`, `eslint.config.js` | Validated with `@firebase/eslint-plugin-security-rules` (0 errors, 0 warnings) and deployed cleanly to the configured Firebase project. |
| Community Chat & Gallery | `firestore.rules` | Guest posts cannot set custom avatars, emails, `userId`, or admin badges; likes enforce atomic `+1`/`-1` counts and bounded lists. |

## PoC Verification

### 1. Client-Side Admin Bypass & Default Credential Login
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Authentication & Hardcoded Credentials |
| Impact | Critical |
| Affected File | `src/context/DataContext.tsx:3501`, `server/routes/studioDataRoutes.ts:39` |
| Test Scenario | Submitting a legacy hardcoded rescue password (`OziAdmin2026!`) or forging `localStorage` session entries directly in the browser to access the Studio dashboard. |

#### How It Was Fixed
Client-side hardcoded password fallbacks and `localStorage`/`sessionStorage` session caches were removed. Login now verifies against `scrypt`-hashed credentials on `/api/studio-auth/login` with per-IP rate limiting and sets an HttpOnly signed cookie backed by an ephemeral in-memory token reference.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Attacker invokes `loginWithCredentials('admin', 'OziAdmin2026!')` or injects a key into `localStorage`. | Session restoration ignores `localStorage` because only `adminSessionTokenRef` and `/api/studio-auth/session` are trusted. |
| 2 | Login request hits `/api/studio-auth/login` in `server/routes/studioDataRoutes.ts`. | `checkAuthRateLimit(ip)` checks IP lockout and `verifyStudioPassword` runs `crypto.scryptSync` + `crypto.timingSafeEqual` against the configured password hash. |
| 3 | Password does not match `scrypt` digest (and 5 failures trigger a 15-minute IP lockout). | **Handled Safely (HTTP 401/429)** |

---

### 2. Unverified Purchase Write & Price Tampering via Paystack / Firestore
#### Summary
| Field | Value |
|---|---|
| Issue Type | Payment Manipulation & Missing Server Authorization |
| Impact | Critical |
| Affected File | `server/services/paystackServerService.ts:255`, `firestore.rules:198` |
| Test Scenario | Sending `amount: 1` or `callbackUrl: "https://evil.example/phish"` to `/api/paystack/initialize`, or calling `setDoc` on `/artbook_purchases/fake_1` from the browser SDK. |

#### How It Was Fixed
Checkout initialization ignores client-sent prices and computes the authoritative XOF price from server catalog data, forces `callback_url` onto the trusted application origin, and Firestore rules forbid client-side creates/updates on `artbook_purchases`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Tampered initialize payload (`amount: 1`, external `callbackUrl`) reaches `server/routes/paystackRoutes.ts`. | `resolveAuthoritativeCheckoutPrice` looks up the real item price from server catalog data; `sanitizePaystackCallbackUrl` rejects cross-host URLs and substitutes `defaultCallback`. |
| 2 | Direct browser write attempts `setDoc(doc(db, 'artbook_purchases', 'fake_1'), { downloadAuthorized: true })`. | Evaluated against `firestore.rules:204` (`allow create, update, delete: if isValidId(purchaseId) && isAdmin();`). |
| 3 | Non-admin request fails `isVerifiedUser()` owner/admin verification. | **Handled Safely (PERMISSION_DENIED / Server Price Enforced)** |

---

### 3. Admin Spoofing & Open Collection Writes in Firestore
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control & Unverified Identity Token Claims |
| Impact | Critical |
| Affected File | `firestore.rules:22`, `firestore.rules:166` |
| Test Scenario | Authenticating with an unverified email account claiming `wilfriedcrea@gmail.com` or custom token claim `role: 'admin'`, or writing malformed payloads to `_health` / `artbook_downloads` / `creator_submissions`. |

#### How It Was Fixed
Added a global catch-all `match /{document=**} { allow read, write: if false; }`, required `request.auth.token.email_verified == true` inside `isWskOwner()` and `hasActiveAdminAccount()`, removed unverified token custom-claim checks, locked `_health` writes to admins, and added strict schema validation helpers (`isValidArtbookDownload`, `isValidCreatorSubmissionCreate`, `isValidReportedCommentCreate`) with `isValidId` path checks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unverified auth token (`email_verified: false`) attempts write to `/series/test`. | `isAdmin()` calls `isWskOwner()` -> `isVerifiedUser()`, which returns `false`. |
| 2 | Unauthenticated write sends `{ status: 'accepted', portfolioUrl: 'javascript:alert(1)' }` to `/creator_submissions/sub_evil`. | `isValidCreatorSubmissionCreate` checks `data.status == 'pending'` and `url.matches('^https?://.*')`. |
| 3 | Malicious payload and unverified admin claim are rejected before persistence. | **Handled Safely (PERMISSION_DENIED)** |

---

### 4. Reflected XSS & Open Redirect via Share Metadata Endpoint
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Scripting (XSS) & Open Redirect |
| Impact | High |
| Affected File | `server.ts:103`, `public/share.php:61` |
| Test Scenario | Requesting `/share.php?title="><script>alert(1)</script>&cover=javascript:alert(1)` or injecting HTML in `desc`/`author` query parameters. |

#### How It Was Fixed
Both Express (`/server.ts` and `/vite.config.ts`) and PHP (`/public/share.php`) endpoints escape all rendered metadata attributes/nodes (`escapeHtml` / `htmlspecialchars(..., ENT_QUOTES, 'UTF-8')`), filter `cover` exclusively to HTTP(S) or root-relative URLs, constrain `targetUrl` safely via JSON/URL encoding, and set `X-Content-Type-Options: nosniff`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Query parameters arrive at `/share.php` handler (`server.ts:117` / `public/share.php:1`). | `cover` fails HTTP(S)/root-relative prefix validation and resets to `'https://ozibd.net/REF.png'`. |
| 2 | `title`, `desc`, and `author` pass through `escapeHtml` / `htmlspecialchars` before HTML template insertion. | Script tags and quotes become inert HTML entities (`&lt;script&gt;`, `&quot;`). |
| 3 | `window.location.replace(...)` receives only JSON-encoded relative `/oeuvre/<encodedSlug>`. | **Handled Safely** |

---

### 5. Unsafe File Upload & SVG Data URI Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted File Upload & Stored/Reflected XSS |
| Impact | High |
| Affected File | `public/api/upload.php`, `src/utils/imageUtils.ts:8`, `src/components/landing/NovelContentRenderer.tsx:111` |
| Test Scenario | Calling `upload.php` without a valid HMAC studio session cookie or uploading a crafted SVG/PHP file, or embedding `![x](data:image/svg+xml;base64,...)` / `javascript:alert(1)` in novel/admin link fields. |

#### How It Was Fixed
`upload.php` validates HMAC-signed studio admin sessions and real binary MIME/dimension headers via `finfo`/`getimagesize`, installs `/uploads/.htaccess` to disable PHP/CGI/SVG execution, and client components route links through `sanitizeSafeHttpUrl` while limiting data URLs exclusively to raster formats (`webp`, `png`, `jpeg`, `jpg`, `gif`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated POST or SVG upload reaches `public/api/upload.php`. | HMAC session validation rejects unauthenticated requests (`HTTP 401`), and `finfo`/allowlist checks block non-raster/executable files (`HTTP 400`). |
| 2 | Markdown image `![x](data:image/svg+xml;base64,...)` or `javascript:` URL enters `NovelContentRenderer` / `AdminSubmissionsManager`. | `isSafeImageUrl` and `sanitizeSafeHttpUrl` reject the unsafe URI scheme and fall back safely. |
| 3 | Neither server upload execution nor browser URI script execution can trigger. | **Handled Safely** |

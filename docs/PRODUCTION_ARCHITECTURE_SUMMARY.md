# OpenView production plan — quick review

October 16, 2026. [Detailed technical plan](PRODUCTION_ARCHITECTURE.md).

**The product:** each client has spaces. Each space has one original tour and alternate design versions, using the same camera positions and connections. Clients can manage photos and hotspots. Only you create AI versions.

**Protect image quality:** keep the full 25 MB photographs throughout the agreed retention period. Make small previews for speed and analysis. Edit only selected areas using high-detail crops. Save a full-resolution composite, then serve zoomable image tiles so visitors get sharp detail without downloading the whole master. The current local demo already makes full-resolution composites; production tile delivery is next.

**AI workflow:** Gemini suggests the same object in both views → you check the match and refine red outlines → an image model edits both views with a shared design reference → you review the draft → save a new variation. Object matching and generated edges still need human review. The originals stay available. No promise of perfect automatic room consistency.

**Hosting:** use Supabase for accounts, client records and private images, Vercel for the app, and a background worker for processing. Keep Cloudinary as an optional later upgrade. Plan roughly $70–105/month in initial platform costs, plus AI, payment fees, traffic overages and your labor. This is a budget, not a guaranteed flat bill.

**Domain:** keep openviewhomes.com. Put your editor at app.openviewhomes.com and tours at tours.openviewhomes.com. No second domain purchase needed.

**What is built locally:** the upload/connection prototype, Room 101 versions, Gemini proposals, red editable selections, paired AI-edit jobs, original-preserving composites, draft review and explicit variation saving. The original white CSS circle is available alongside floor and wall styles. Paid generation and visual quality verification are recorded separately in the verification document.

**Before real clients:** connect production accounts/storage, enforce client/operator permissions, finish reliable upload/publishing, test backups and billing, approve service terms/prices, test phones and zoom quality, and review both Room 101 hotspot positions. Local files and localhost are not production hosting.

**Later:** floor-plan minimap, richer hotspots and analytics, guided video routes, then measured floor plans and real 3D animation using additional capture/geometry. Two panoramas alone are not a reliable 3D scan.

**Approve next:** Supabase-first storage; existing-domain subdomains; original-preserving tile pipeline; operator-reviewed AI workflow. Review pricing separately in the business summary.

### Latest demo improvement — October 17
You can now brush the area to change and erase anything that must stay. New edits blend softly into the original; give replacements space for their new shape and shadow. A larger viewer and stacked phone layout make review easier. This improves the cutout problem, but realistic matching across angles still needs human review. Real-phone testing and secure sharing remain to do.

### Phone preview now available
Open **Phone preview** in AI Studio for a Wi-Fi link and pairing code. Your phone can compare saved room versions and walk between both positions. It cannot run AI edits. Keep this computer awake; the preview expires after eight hours. This is a local demo, with production hosting and accounts still planned.

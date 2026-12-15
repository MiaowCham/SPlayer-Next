---
title: Fork Notes
---

# Fork Notes

These notes explain how the upstream [User Agreement and Disclaimer](/en/agreement) and [Privacy Policy](/en/privacy) apply to SPlayer-Next · MiaowCham Fork Edition. They are explanatory notes, not a modification or replacement of the original legal texts, which remain unchanged. Rights and obligations under the original documents and AGPL-3.0 are not reduced by these notes; if the notes conflict with the original documents or AGPL-3.0, the original documents and AGPL-3.0 prevail.

## User Agreement and Disclaimer

### Section 1, “Developer”

The original defines “Developer” as the copyright holders and open-source contributors, including the `SPlayer-Dev` GitHub organization and project author. For this fork:

- Copyright, attribution and contributor rights in the upstream project remain with the upstream author and contributors.
- This fork is a personal fork developed from upstream and maintained independently by MiaowCham. It is not an official release of `SPlayer-Dev`. Fork modifications, builds and support are MiaowCham's responsibility and are not published in the name of the upstream organization or original author.
- Developer obligations in the original that concern this fork's releases, maintenance or support are handled by the fork maintainer according to the fork's actual practices. Upstream authors and contributors assume no additional responsibility for changes made by this fork.

### Section 3.4, Source code hosting

The original lists the upstream official source repository. This fork's source is hosted at [MiaowCham/SPlayer-Next](https://github.com/MiaowCham/SPlayer-Next); the upstream project remains at [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next). This fork continues to be released under AGPL-3.0 and retains the original copyright, license and attribution notices.

### Section 7.2, Names and marks

The original terms about “SPlayer”, “SPlayer Next” and related visual assets continue to apply. This fork identifies itself as `SPlayer-Next · MiaowCham Fork Edition`; this does not claim official authorization, sponsorship or endorsement from upstream. Original author and contributor credits remain.

### Section 10, Distribution channels and security (10.1–10.3)

- **10.1 Distribution:** The upstream official repository and website listed in the original apply to the upstream project. Fork releases and packages are published in [this fork's Releases](https://github.com/MiaowCham/SPlayer-Next/releases), and this documentation site is built from `docs/` in this fork. The upstream website does not offer fork builds or downloads.
- **10.2 Third-party routes and redistribution:** This fork's download page provides only direct links to GitHub Releases, with no third-party download routes. Mirrors, app stores, forums, repackaged builds and redistributions are not controlled by the fork or upstream maintainers and are not official releases of this fork.
- **10.3 Security risks:** Builds obtained outside this fork's release channels may be modified, bundled, outdated or malicious. The original risk notice applies; prefer this fork's Releases.

### Section 11, Updates (11.1–11.2)

- **11.1:** The fork app can check for and download this fork's stable builds, CI builds or upstream stable builds according to the update channel selected by the user. CI builds are pre-releases produced after tests and may be unstable; upstream stable builds do not include this fork's changes.
- **11.2:** The disclaimer about not guaranteeing continued maintenance or availability of a particular release continues to apply to this fork.

### Sections 13–14, Disclaimer and limitation of liability

The original disclaimer and limitation of liability continue to apply to this fork. Upstream authors and contributors make no additional commitments for this fork's modifications, builds, releases or support; the fork maintainer makes no additional commitments for upstream official builds. Other terms and AGPL-3.0 obligations continue to apply.

### Section 16.1, Agreement revisions

The original publication method applies to upstream official channels. Fork revisions will be published through the documentation pages and commit history in this fork's GitHub repository and may be noted in release notes or in the app. Upstream agreement revisions remain maintained by upstream.

### Section 19, Contact

The upstream repository, website and email listed in the original belong to upstream support channels. This fork provides no separate contact email; use [this fork's Issues](https://github.com/MiaowCham/SPlayer-Next/issues) for fork questions, privacy requests or agreement questions. For upstream project matters, use the upstream repository's support channels.

## Privacy Policy

### Sections 2.1 and 2.2, Information you provide; local runtime and cache data

The original describes credentials, preferences, local caches and diagnostic logs. This fork adds:

- Lyric source preferences, managed lyrics, lyric versions and per-version offsets, and device latency are stored locally by default.
- Lyric management and standalone audition do not write preview records into main playback statistics, system media reporting or streaming-service play records.

### Section 3, Purpose

The original limits how information is used. This fork's lyric data is used only for local display, synchronisation and lyric source requests initiated by you; it is not used for advertising, profiling or reporting back to the fork maintainer.

### Section 4, Third-party services and extensions

- **Plugin market:** The fork continues to use upstream [SPlayer-Dev/plugins](https://github.com/SPlayer-Dev/plugins) and does not operate a separate market. Other third-party services remain the responsibility of their respective operators.

### Sections 5.1–5.2, Storage and protection

The original local-storage and credential-protection rules continue to apply. The lyric data, version offsets and device latency described above remain local until you clear them or delete the local data directory.

### Section 6, Your controls

The original access, correction and deletion methods remain applicable. Fork data such as lyric management records, version offsets and device latency can be cleared in the corresponding settings or local data directory, including through cache categories, lyric management and deleting the local application data directory.

### Section 8, Policy updates

The original statement about publishing updates on the “official documentation site” refers, for this fork, to the documentation pages and commit history in this fork's GitHub repository. Fork updates may also be noted in release notes or in the app. Upstream policy revisions remain maintained by upstream.

### Section 9, Contact

The upstream repository, website and email listed in the original belong to upstream support channels. This fork provides no separate contact email; use [this fork's Issues](https://github.com/MiaowCham/SPlayer-Next/issues). For upstream project matters, use the upstream repository's support channels.

> These notes only explain how the original documents apply to this fork and are not legal advice. See the original [User Agreement and Disclaimer](/en/agreement) and [Privacy Policy](/en/privacy).

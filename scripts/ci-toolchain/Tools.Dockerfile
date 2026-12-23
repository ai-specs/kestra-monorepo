FROM --platform=linux/amd64 mcr.microsoft.com/playwright@sha256:5b8f294aff9041b7191c34a4bab3ac270157a28774d4b0660e9743297b697e48 AS chromium
FROM --platform=linux/amd64 ghcr.io/ai-specs/kestra-amis-probe-compiler@sha256:c4d91bb9b62970eb6da058e492add31af6f8a786bf93b75d4b877a8aa3f53c6d AS compiler
FROM scratch
LABEL org.opencontainers.image.source="https://github.com/ai-specs/kestra-monorepo"
COPY --from=chromium /ms-playwright /tools/browsers
COPY jdk /tools/jdk
COPY browser-client /tools/browser-client
COPY --from=compiler /compiler.jar /tools/compiler.jar
CMD ["/tools/jdk/bin/java"]

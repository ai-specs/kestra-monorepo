FROM --platform=linux/amd64 mcr.microsoft.com/playwright@sha256:5b8f294aff9041b7191c34a4bab3ac270157a28774d4b0660e9743297b697e48 AS chromium
FROM scratch
LABEL org.opencontainers.image.source="https://github.com/ai-specs/kestra-monorepo"
COPY --from=chromium /ms-playwright /tools/browsers
COPY jdk /tools/jdk
COPY browser-client /tools/browser-client
COPY compiler.jar /tools/compiler.jar
CMD ["/tools/jdk/bin/java"]

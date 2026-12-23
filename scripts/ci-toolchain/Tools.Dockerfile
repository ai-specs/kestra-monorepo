FROM --platform=linux/amd64 mcr.microsoft.com/playwright@sha256:5b8f294aff9041b7191c34a4bab3ac270157a28774d4b0660e9743297b697e48 AS chromium
COPY stage-browser-libs.sh /stage-browser-libs.sh
RUN bash /stage-browser-libs.sh
FROM scratch
LABEL org.opencontainers.image.source="https://github.com/ai-specs/kestra-monorepo"
COPY --from=chromium /ms-playwright /tools/browsers
COPY --from=chromium /browser-libs /tools/browser-libs
COPY node /tools/node
COPY root-node-modules /tools/root-node-modules
COPY root-lock.sha256 /tools/root-lock.sha256
COPY jdk /tools/jdk
COPY browser-client /tools/browser-client
COPY compiler.jar /tools/compiler.jar
CMD ["/tools/jdk/bin/java"]

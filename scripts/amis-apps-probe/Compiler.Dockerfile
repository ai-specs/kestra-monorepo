FROM scratch
LABEL org.opencontainers.image.source="https://github.com/ai-specs/kestra-monorepo"
COPY micronaut-inject-java-4.10.33.jar /compiler.jar
CMD ["/compiler.jar"]

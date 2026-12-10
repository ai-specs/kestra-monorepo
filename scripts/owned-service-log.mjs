// Masks secrets in retained service output. Keyword-bearing lines stay whole-line redacted, so a secret with an
// unexpected shape is still removed. Secrets that carry no keyword are masked in place: URL credentials, JWTs,
// "key=" query values and provider tokens. What remains of such a line is still useful for diagnosis.
const KEYWORD_LINE=/token|password|secret|cookie|authorization|Bearer|[?&](?:sig|se|ske|skt|sv)=|eyJ[A-Za-z0-9_-]+\.|[?&](?:state|code)=/i
const VALUES=[
  [/(\w[\w+.-]*:\/\/[^/\s:@]+:)[^@\s]+@/g,'$1[redacted]@'],
  [/\beyJ[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*)*/g,'[redacted]'],
  [/([?&]key=)[^&\s]+/gi,'$1[redacted]'],
  [/\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+)\b/g,'[redacted]']
]
export function redactOwnedServiceLog(text) {
  return String(text??'').split('\n').map(line=>KEYWORD_LINE.test(line)
    ?'[credential-bearing line redacted]':VALUES.reduce((masked,[pattern,replacement])=>masked.replace(pattern,replacement),line)).join('\n')
}

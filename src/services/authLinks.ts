const scheme =
  process.env.EXPO_PUBLIC_APP_ENV === "development"
    ? "rajscalper88-dev"
    : "rajscalper88";
export const redirects = {
  verify: scheme + ":///verify",
  reset: scheme + ":///reset",
  oauth: scheme + ":///oauth",
};
export function callbackCode(
  params: Record<string, string | string[] | undefined>,
) {
  const { code, error, error_code, error_description } = params;
  return !error &&
    !error_code &&
    !error_description &&
    typeof code === "string" &&
    code.trim()
    ? code
    : null;
}

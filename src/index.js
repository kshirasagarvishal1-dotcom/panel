export default {
  async fetch(request, env) {
    // Static demo only. No authentication, Firebase, SMS, or OTP APIs.
    return env.ASSETS.fetch(request);
  }
};

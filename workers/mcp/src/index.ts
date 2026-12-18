let _app: typeof import("./app") | null = null;
export default {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
    if (!_app) _app = await import("./app");
    const target = (_app.default ?? _app) as any;
    return target.fetch(request, env, ctx);
  },
};

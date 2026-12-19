export default {
  async fetch(request: Request): Promise<Response> {
    const { handleWorkerRequest } = await import("./app");
    return handleWorkerRequest(request);
  },
};

interface ServerlessRequest {
  method?: string;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
}

export default function handler(_req: ServerlessRequest, res: ServerlessResponse) {
  return res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
}

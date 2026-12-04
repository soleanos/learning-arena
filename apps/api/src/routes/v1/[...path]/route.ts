import "../../../api/v1";
import { dispatch } from "../../../api/router";

export const maxDuration = 300;

type Params = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, { params }: Params) {
  return dispatch(request, "GET", (await params).path);
}

export async function POST(request: Request, { params }: Params) {
  return dispatch(request, "POST", (await params).path);
}

export async function PATCH(request: Request, { params }: Params) {
  return dispatch(request, "PATCH", (await params).path);
}

export async function DELETE(request: Request, { params }: Params) {
  return dispatch(request, "DELETE", (await params).path);
}

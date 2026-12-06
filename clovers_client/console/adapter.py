from pathlib import Path
from io import BytesIO
from functools import partial
from fastapi import WebSocket
from clovers import Adapter
from clovers.logger import logger
from clovers_client.console import Client
from clovers_client.event import PermissionLiteral
from clovers_client.result import OverallResult, SegmentedResult
from clovers_client.result import FileLike, SequenceMessage, SegmentedMessage, GroupMessage, PrivateMessage
from .utils import md5, upload, image_url, detect_suffix
from typing import Any
from collections.abc import Callable, Coroutine
from .protocol import MessageEvent, ConsoleMessage, ChatMessage, FileMessage, Message

type SendMethod = Callable[[Message], Coroutine[Any, Any, None]]


ADAPTER = Adapter("CONSOLE")


@ADAPTER.send_method("console")
async def send_console(message: list[str], send: SendMethod):
    data: ConsoleMessage = {"type": "system", "data": message}
    await send(data)


@ADAPTER.send_method("at")
async def send_at(message: str, recv: MessageEvent, send: SendMethod, client: Client):
    data: ChatMessage = {
        "type": "user",
        "text": "",
        "images": [],
        "at": [message],
        "senderId": client.bot_nickname,
        "senderName": client.bot_nickname,
        "avatar": client.bot_avatar,
        "groupId": recv["groupId"],
        "groupName": recv["groupName"],
        "groupAvatar": recv["groupAvatar"],
        "permission": "Member",
    }
    await send(data)


@ADAPTER.send_method("text")
async def send_text(message: str, recv: MessageEvent, send: SendMethod, client: Client):
    data: ChatMessage = {
        "type": "user",
        "text": message,
        "images": [],
        "at": [],
        "senderId": client.bot_nickname,
        "senderName": client.bot_nickname,
        "avatar": client.bot_avatar,
        "groupId": recv["groupId"],
        "groupName": recv["groupName"],
        "groupAvatar": recv["groupAvatar"],
        "permission": "Member",
    }
    await send(data)


def file2bytes(file: FileLike):
    match file:
        case Path():
            return file.read_bytes()
        case BytesIO():
            return file.getvalue()
        case bytes():
            return file
        case _:
            raise TypeError(f"Unsupported type: {type(file)}")


@ADAPTER.send_method("image")
async def send_image(message: FileLike, recv: MessageEvent, send: SendMethod, client: Client):
    data: ChatMessage = {
        "type": "user",
        "at": [],
        "text": "",
        "images": [message if isinstance(message, str) else upload(client.stores_dir, file2bytes(message))],
        "senderId": client.bot_nickname,
        "senderName": client.bot_nickname,
        "avatar": client.bot_avatar,
        "groupId": recv["groupId"],
        "groupName": recv["groupName"],
        "groupAvatar": recv["groupAvatar"],
        "permission": "Member",
    }
    await send(data)


@ADAPTER.send_method("list")
async def send_list(message: SequenceMessage, recv: MessageEvent, send: SendMethod, client: Client):
    at: list[str] = []
    text: list[str] = []
    images: list[str] = []
    for result in message:
        match result.key:
            case "at":
                at.append(result.data)
            case "text":
                text.append(result.data)
            case "image":
                images.append(image if isinstance(image := result.data, str) else upload(client.stores_dir, file2bytes(image)))
    data: ChatMessage = {
        "type": "user",
        "text": "\n".join(text),
        "images": images,
        "at": at,
        "senderId": client.bot_nickname,
        "senderName": client.bot_nickname,
        "avatar": client.bot_avatar,
        "groupId": recv["groupId"],
        "groupName": recv["groupName"],
        "groupAvatar": recv["groupAvatar"],
        "permission": "Member",
    }
    await send(data)


@ADAPTER.send_method("voice")
def send_voice(message: FileLike, recv: MessageEvent, send: SendMethod, client: Client):
    return send(build_file_message(message, "audio", recv, client))


@ADAPTER.send_method("video")
def send_video(message: FileLike, recv: MessageEvent, send: SendMethod, client: Client):
    return send(build_file_message(message, "video", recv, client))


@ADAPTER.send_method("file")
async def send_file(message: FileLike, recv: MessageEvent, send: SendMethod, client: Client):
    await send(build_file_message(message, "application", recv, client))


def flle_to_url(message: FileLike, client: Client):
    match message:
        case str():
            if message.startswith("http"):
                return message
            file = Path(message)
            file_data = file.read_bytes()
            suffix = file.suffix
        case Path():
            file_data = message.read_bytes()
            suffix = message.suffix
        case bytes():
            file_data = message
            suffix = detect_suffix(file_data)
        case BytesIO():
            file_data = message.getvalue()
            suffix = detect_suffix(file_data)
        case _:
            raise TypeError("file message must be FileLike")
    folder = client.stores_dir / "file"
    file_name = f"{md5(file_data)}.{suffix}"
    file_path = folder / file_name
    file_path.write_bytes(file_data)
    return f"/download/file/{file_name}"


def build_file_message(
    message: FileLike,
    mime: str,
    recv: MessageEvent,
    client: Client,
) -> FileMessage:
    return {
        "type": "file",
        "mime": mime,
        "file": flle_to_url(message, client),
        "senderId": client.bot_nickname,
        "senderName": client.bot_nickname,
        "avatar": client.bot_avatar,
        "groupId": recv["groupId"],
        "groupName": recv["groupName"],
        "groupAvatar": recv["groupAvatar"],
        "permission": "Member",
    }


async def send_result(result: OverallResult | SegmentedResult, recv: MessageEvent, send: SendMethod, client: Client):
    match result.key:
        case "at":
            await send_at(result.data, recv, send, client)
        case "text":
            await send_text(result.data, recv, send, client)
        case "image":
            await send_image(result.data, recv, send, client)
        case "list":
            await send_list(result.data, recv, send, client)
        case "segmented":
            await send_segmented(result.data, recv, send, client)
        case "file":
            await send_file(result.data, recv, send, client)
        case "console":
            await send_console(result.data, send)
        case _:
            logger.warning(f"Unsupported send_method: {result.key}")


@ADAPTER.send_method("segmented")
async def send_segmented(message: SegmentedMessage, recv: MessageEvent, send: SendMethod, client: Client):
    async for result in message:
        await send_result(result, recv, send, client)


@ADAPTER.send_method("group_message")
async def _(message: GroupMessage, recv: MessageEvent, ws: WebSocket, client: Client):
    result = message["data"]
    group_id = message["group_id"]
    redirect: MessageEvent = {
        "groupId": group_id,
        "groupName": "",
        "groupAvatar": "",
    }  # type: ignore
    if group_id in client.public_groups:
        send = partial(client.broadcast, recv)
    else:
        send = partial(client.unicast, ws, recv)
    await send_result(result, redirect, send, client)


@ADAPTER.send_method("private_message")
async def _(message: PrivateMessage, recv: MessageEvent, ws: WebSocket, client: Client):
    result = message["data"]
    senderId = recv["senderId"]
    if senderId != message["user_id"]:
        raise ValueError("私聊消息的目标只能是触发事件发送者自身")
    redirect: MessageEvent = {
        "groupId": "private",
        "groupName": client.bot_nickname,
        "groupAvatar": client.bot_avatar,
    }  # type: ignore
    await send_result(result, redirect, partial(client.unicast, ws, recv), client)


@ADAPTER.property_method("bot_nickname")
async def _(client: Client) -> str:
    return client.bot_nickname


@ADAPTER.property_method("to_me")
async def _(recv: MessageEvent, client: Client) -> bool:
    return recv["to_me"] or (client.bot_nickname in recv["at"])


@ADAPTER.property_method("at")
async def _(recv: MessageEvent) -> list[str]:
    return recv["at"]


@ADAPTER.property_method("image_list")
async def _(recv: MessageEvent, client: Client) -> list[str]:
    return [x for url in recv["images"] if (x := image_url(client.stores_dir, url))]


@ADAPTER.property_method("user_id")
async def _(recv: MessageEvent) -> str:
    return recv["senderId"]


@ADAPTER.property_method("nickname")
async def _(recv: MessageEvent) -> str:
    return recv["senderName"]


@ADAPTER.property_method("avatar")
async def _(recv: MessageEvent) -> str:
    return recv["avatar"]


@ADAPTER.property_method("group_id")
async def _(recv: MessageEvent) -> str | None:
    return None if recv["groupId"] == "private" else recv["groupId"]


@ADAPTER.property_method("group_avatar")
async def _(recv: MessageEvent) -> str:
    return recv["groupAvatar"]


@ADAPTER.property_method("permission")
async def _(recv: MessageEvent) -> PermissionLiteral:
    match recv["permission"]:
        case "SuperUser":
            return 3
        case "Owner":
            return 2
        case "Admin":
            return 1
        case _:
            return 0

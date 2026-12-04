import { useAccount } from "../account/AccountProvider";
import FriendsPanel from "./FriendsPanel";

/** 好友页：搜索用户、关注 / 粉丝 / 互关好友，与个人资料分开 */
export default function FriendsPage() {
  const { type, user } = useAccount();
  const enabled = type === "cloud" && Boolean(user);
  const hint =
    type === "cloud-offline"
      ? "云端离线，恢复网络后可搜索用户并查看好友与关注。"
      : type === "cloud-expired"
        ? "云端登录已失效，请重新登录后使用好友功能。"
        : "好友与关注功能需要登录云端账号。当前为本地模式，数据仅保存在本机。";

  return <FriendsPanel enabled={enabled} disabledHint={hint} />;
}

// 《福星碰碰》公告配置：改公告只改下面 NOTICE 对象，推送上线即生效，不用发版。
// 字段说明：
//   id      公告唯一编号，玩家关掉后不再弹同一条；发新公告换一个新 id。
//   title   弹窗标题。
//   content 正文，\n 换行，客户端自动折行。
//   version 本公告对应的最新版本号（与体验版/正式版版本号一致）；
//           玩家当前版本低于它时，弹窗带「立即更新」按钮（新版下载就绪后）。
//   force   true=重大版强制更新：新版就绪后主菜单/结算页只给「立即更新」，
//           关卡中绝不打断；false=普通公告，可关掉稍后再更。
// 不想弹公告时把 NOTICE 改为 null。
const NOTICE = {
  id: '2027-01-02-v0720',
  title: '新版本更新啦',
  content: '福星碰碰更新到 0.7.20：\n新增公告与更新提醒，\n以后有新版本会在这里告诉你。\n进度都在，更新不丢存档。',
  version: '0.7.20',
  force: false,
};

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, notice: NOTICE }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

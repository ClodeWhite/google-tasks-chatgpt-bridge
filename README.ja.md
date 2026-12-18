# Google Tasks → ChatGPT Bridge

[English](README.md)

Google Tasks の情報を ChatGPT から必要なときに同期・参照するための個人開発ツールです。Google Sheets と Google Apps Script (GAS) を利用し、専用サーバーや定期実行を必要としない構成にしました。

**バージョン：1.1.0**

## 開発背景と設計

ChatGPT でタスクを整理する際、手動で情報を転記する手間を減らすことを目的としています。Google Sheets をデータの保存先兼、同期手順の設定場所として利用します。

```mermaid
flowchart LR
    C[ChatGPT] -->|設定取得・同期要求| S[Google Sheets]
    S -->|IMPORTDATA| A[Apps Script]
    A -->|Tasks API| T[Google Tasks]
    T --> A
    A -->|スナップショット更新| S
    S -->|更新確認・データ取得| C
```

- オンデマンド同期：常時稼働するサーバーや定期ポーリングが不要。
- ページネーション：複数のタスクリストと完了済みタスクを含めて取得。
- 重複実行対策：有効期限120秒の使い捨て nonce とスクリプトロック。
- 更新確認：状態と同期時刻を照合し、古いデータを最新情報として扱わない。

## v1.1 の改善

初期版では、別のチャットで同期手順を認識できない問題がありました。そこで、接続先と呼び出し手順を非公開のスプレッドシート内の config に集約しました。GAS のコードを変更せず、別のチャットから設定を発見して同期できる構成に改善しました。

2026年12月18日の手動結合テストでは、別チャットからの同期、更新時刻の確認、タスク ID による追加・削除の検出、同期後の IDLE 復帰を確認しました。自動テストによる網羅的な検証ではありません。

## 導入・利用方法

1. 非公開の Google スプレッドシートを作成し、Tasks、config、Control の3シートを用意する。
2. [Code.gs](Code.gs) を GAS に配置し、スプレッドシート ID を設定する。Google Tasks 拡張サービスを有効化し、初回実行で権限を許可する。
3. Web アプリとしてデプロイし、非公開の config に実際の /exec URL を設定する。
4. [英語版の設定表](README.md#discoverable-configuration) に従って config を構成する。Control の初期状態は IDLE とする。
5. Google Drive / Sheets の読み書きが可能な ChatGPT 環境から同期を依頼する。

利用例：「Google Tasks ChatGPT Bridge を使って最新のタスクに同期し、追加されたタスクと総件数を教えてください。」

## セキュリティと課題

Web アプリはデプロイしたユーザーの権限で実行されるため、URL・スプレッドシート・nonce は非公開とします。エンドポイントはタスクの内容ではなく処理状態のみを返します。nonce は完全な認証の代替ではありません。

IMPORTDATA の遅延や #N/A、コネクタのレート制限、書き込み中断、ツール選択の誤りが発生する場合があります。同期結果は状態と更新時刻で確認します。数式インジェクション対策、スナップショットの原子的な更新、複数クライアントの同時操作への対応は今後の課題です。

## 使用技術

JavaScript / Google Apps Script / Google Tasks API / Google Sheets / ChatGPT Google Drive connector

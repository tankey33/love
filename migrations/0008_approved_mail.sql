ALTER TABLE settings ADD COLUMN mail_approved_subject TEXT NOT NULL DEFAULT '【难聚三人】全员同意 · {{name}}';
ALTER TABLE settings ADD COLUMN mail_approved_body TEXT NOT NULL DEFAULT '{{recipient}}，你好！

三人均已同意，活动正式成立！请按约定时间准时参加。

活动：{{name}}
发起人：{{creator}}
时间：{{time}}
地点：{{location}}
确认进度：{{progress}}
状态：{{status}}

打开详情或添加到日历：{{link}}
事件编号：{{event}}';

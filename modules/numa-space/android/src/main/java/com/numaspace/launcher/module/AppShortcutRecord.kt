package com.numaspace.launcher.module

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class AppShortcutRecord : Record {
  @Field
  var id: String = ""

  @Field
  var packageName: String = ""

  @Field
  var label: String = ""
}

package com.miniworkspace.launcher.module

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class LauncherStatusRecord : Record {
  @Field
  var isDefault: Boolean = false

  @Field
  var isStale: Boolean = false
}

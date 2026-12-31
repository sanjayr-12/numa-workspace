package com.numaspace.launcher.module

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class InstalledAppRecord : Record {
  @Field
  var packageName: String = ""

  @Field
  var activityName: String = ""

  @Field
  var label: String = ""

  @Field
  var isSystem: Boolean = false

  @Field
  var applicationCategory: String? = null
}

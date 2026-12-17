package com.numaspace.launcher.module

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class BatteryStatusRecord : Record {
  @Field
  var percentage: Int = 0

  @Field
  var charging: Boolean = false
}

package com.pressurediary.models

import kotlinx.serialization.Serializable
import org.jetbrains.exposed.sql.ReferenceOption
import org.jetbrains.exposed.sql.Table
import org.jetbrains.exposed.sql.javatime.datetime

object Readings : Table("readings") {
    val id         = integer("id").autoIncrement()
    val userId     = integer("user_id").references(Users.id, onDelete = ReferenceOption.CASCADE).nullable()
    val systolic   = integer("systolic")
    val diastolic  = integer("diastolic")
    val pulse      = integer("pulse").nullable()
    val recordedAt = datetime("recorded_at")
    val timeOfDay  = varchar("time_of_day", 16) // "morning" | "evening" | "other"
    val notes      = text("notes").nullable()

    override val primaryKey = PrimaryKey(id)
}

@Serializable
data class ReadingRequest(
    val systolic: Int,
    val diastolic: Int,
    val pulse: Int? = null,
    val recordedAt: String? = null,
    val timeOfDay: String = "other",
    val notes: String? = null
)

@Serializable
data class ReadingResponse(
    val id: Int,
    val systolic: Int,
    val diastolic: Int,
    val pulse: Int?,
    val recordedAt: String,
    val timeOfDay: String,
    val notes: String?,
    val colorCode: String
)

@Serializable
data class StatsWindow(
    val days: Int,
    val avgSystolic: Double,
    val avgDiastolic: Double,
    val minSystolic: Int,
    val maxSystolic: Int,
    val minDiastolic: Int,
    val maxDiastolic: Int,
    val readingCount: Int
)

@Serializable
data class StatsResponse(
    val last7Days: StatsWindow,
    val last30Days: StatsWindow
)

fun colorCode(systolic: Int, diastolic: Int): String = when {
    systolic > 150 || diastolic > 100 -> "red"
    systolic > 130 || diastolic > 80  -> "yellow"
    else                               -> "green"
}

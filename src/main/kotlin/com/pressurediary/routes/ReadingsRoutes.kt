package com.pressurediary.routes

import com.pressurediary.UnauthorizedException
import com.pressurediary.models.*
import io.ktor.http.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.sessions.*
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import org.jetbrains.exposed.sql.transactions.transaction
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

fun Route.readingsRoutes() {
    val isoFormatter = DateTimeFormatter.ISO_LOCAL_DATE_TIME

    get("/readings") {
        val session = call.sessions.get<UserSession>() ?: throw UnauthorizedException()
        val rows = transaction {
            Readings.selectAll()
                .where { Readings.userId eq session.userId }
                .orderBy(Readings.recordedAt, SortOrder.DESC)
                .map { row ->
                    ReadingResponse(
                        id        = row[Readings.id],
                        systolic  = row[Readings.systolic],
                        diastolic = row[Readings.diastolic],
                        pulse     = row[Readings.pulse],
                        recordedAt = row[Readings.recordedAt].format(isoFormatter),
                        timeOfDay = row[Readings.timeOfDay],
                        notes     = row[Readings.notes],
                        colorCode = colorCode(row[Readings.systolic], row[Readings.diastolic])
                    )
                }
        }
        call.respond(rows)
    }

    post("/readings") {
        val session = call.sessions.get<UserSession>() ?: throw UnauthorizedException()
        val req = call.receive<ReadingRequest>()
        require(req.systolic in 60..300)  { "systolic must be between 60 and 300" }
        require(req.diastolic in 40..200) { "diastolic must be between 40 and 200" }
        req.pulse?.let { require(it in 30..250) { "pulse must be between 30 and 250" } }
        require(req.timeOfDay in listOf("morning", "evening", "other")) {
            "timeOfDay must be morning, evening, or other"
        }

        val timestamp = if (req.recordedAt != null)
            LocalDateTime.parse(req.recordedAt, isoFormatter)
        else
            LocalDateTime.now()

        val newId = transaction {
            Readings.insert {
                it[userId]     = session.userId
                it[systolic]   = req.systolic
                it[diastolic]  = req.diastolic
                it[pulse]      = req.pulse
                it[recordedAt] = timestamp
                it[timeOfDay]  = req.timeOfDay
                it[notes]      = req.notes
            } get Readings.id
        }

        call.respond(
            HttpStatusCode.Created,
            ReadingResponse(
                id        = newId,
                systolic  = req.systolic,
                diastolic = req.diastolic,
                pulse     = req.pulse,
                recordedAt = timestamp.format(isoFormatter),
                timeOfDay = req.timeOfDay,
                notes     = req.notes,
                colorCode = colorCode(req.systolic, req.diastolic)
            )
        )
    }

    delete("/readings/{id}") {
        val session = call.sessions.get<UserSession>() ?: throw UnauthorizedException()
        val id = call.parameters["id"]?.toIntOrNull()
            ?: throw IllegalArgumentException("Invalid id")
        val deleted = transaction {
            // Only delete if the reading belongs to this user
            Readings.deleteWhere {
                (Readings.id eq id) and (Readings.userId eq session.userId)
            }
        }
        if (deleted == 0) {
            call.respond(HttpStatusCode.NotFound, mapOf("error" to "Reading not found"))
        } else {
            call.respond(HttpStatusCode.NoContent)
        }
    }
}

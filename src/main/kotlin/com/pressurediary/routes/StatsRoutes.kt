package com.pressurediary.routes

import com.pressurediary.UnauthorizedException
import com.pressurediary.models.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.sessions.*
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.transactions.transaction
import java.time.LocalDateTime

fun Route.statsRoutes() {
    get("/stats") {
        val session = call.sessions.get<UserSession>() ?: throw UnauthorizedException()
        val now = LocalDateTime.now()

        fun windowStats(days: Int): StatsWindow {
            val since = now.minusDays(days.toLong())
            return transaction {
                val rows = Readings.selectAll()
                    .where { (Readings.userId eq session.userId) and (Readings.recordedAt greaterEq since) }
                    .map { Pair(it[Readings.systolic], it[Readings.diastolic]) }

                if (rows.isEmpty()) {
                    StatsWindow(days, 0.0, 0.0, 0, 0, 0, 0, 0)
                } else {
                    StatsWindow(
                        days         = days,
                        avgSystolic  = rows.map { it.first }.average(),
                        avgDiastolic = rows.map { it.second }.average(),
                        minSystolic  = rows.minOf { it.first },
                        maxSystolic  = rows.maxOf { it.first },
                        minDiastolic = rows.minOf { it.second },
                        maxDiastolic = rows.maxOf { it.second },
                        readingCount = rows.size
                    )
                }
            }
        }

        call.respond(StatsResponse(windowStats(7), windowStats(30)))
    }
}

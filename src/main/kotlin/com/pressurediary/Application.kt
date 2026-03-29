package com.pressurediary

import com.pressurediary.models.UserSession
import com.pressurediary.routes.authRoutes
import com.pressurediary.routes.readingsRoutes
import com.pressurediary.routes.statsRoutes
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.application.*
import io.ktor.server.http.content.*
import io.ktor.server.netty.*
import io.ktor.server.plugins.calllogging.*
import io.ktor.server.plugins.contentnegotiation.*
import io.ktor.server.plugins.cors.routing.*
import io.ktor.server.plugins.statuspages.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.sessions.*
import io.ktor.util.*
import kotlinx.serialization.json.Json

class UnauthorizedException(message: String = "Требуется авторизация") : Exception(message)

fun main(args: Array<String>): Unit = EngineMain.main(args)

fun Application.module() {
    DatabaseFactory.init()

    val sessionSecret = System.getenv("SESSION_SECRET")
        ?: "4f3e8a2b1c9d6e7f0a1b2c3d4e5f6a7b4f3e8a2b1c9d6e7f0a1b2c3d4e5f6a7b"

    install(Sessions) {
        cookie<UserSession>("pd_session") {
            cookie.httpOnly = true
            cookie.path = "/"
            cookie.maxAgeInSeconds = 60L * 60 * 24 * 30 // 30 дней
            transform(SessionTransportTransformerMessageAuthentication(hex(sessionSecret)))
        }
    }

    install(ContentNegotiation) {
        json(Json {
            prettyPrint = true
            isLenient = true
            ignoreUnknownKeys = true
        })
    }

    install(CORS) {
        anyHost()
        allowHeader(HttpHeaders.ContentType)
    }

    install(CallLogging)

    install(StatusPages) {
        exception<UnauthorizedException> { call, cause ->
            call.respond(HttpStatusCode.Unauthorized, mapOf("error" to cause.message))
        }
        exception<IllegalArgumentException> { call, cause ->
            call.respond(HttpStatusCode.BadRequest, mapOf("error" to (cause.message ?: "Bad request")))
        }
        exception<Throwable> { call, cause ->
            call.application.log.error("Unhandled exception", cause)
            call.respond(HttpStatusCode.InternalServerError, mapOf("error" to "Internal server error"))
        }
    }

    routing {
        route("/api") {
            authRoutes()
            readingsRoutes()
            statsRoutes()
        }

        staticResources("/", "static") {
            default("index.html")
        }
    }
}

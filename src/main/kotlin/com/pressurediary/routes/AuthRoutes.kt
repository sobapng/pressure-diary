package com.pressurediary.routes

import com.pressurediary.UnauthorizedException
import com.pressurediary.models.AuthRequest
import com.pressurediary.models.AuthResponse
import com.pressurediary.models.UserSession
import com.pressurediary.models.Users
import io.ktor.http.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.sessions.*
import org.jetbrains.exposed.exceptions.ExposedSQLException
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.transactions.transaction
import org.mindrot.jbcrypt.BCrypt

fun Route.authRoutes() {

    // POST /api/auth/register
    post("/auth/register") {
        val req = call.receive<AuthRequest>()
        require(req.username.length in 3..32) { "Логин должен содержать от 3 до 32 символов" }
        require(req.username.matches(Regex("[a-zA-Z0-9_]+"))) { "Логин может содержать только буквы, цифры и _" }
        require(req.password.length >= 6) { "Пароль должен содержать минимум 6 символов" }

        val hash = BCrypt.hashpw(req.password, BCrypt.gensalt())

        val newId = try {
            transaction {
                Users.insert {
                    it[username]     = req.username
                    it[passwordHash] = hash
                } get Users.id
            }
        } catch (e: ExposedSQLException) {
            // Unique constraint violation → username taken
            call.respond(HttpStatusCode.Conflict, mapOf("error" to "Пользователь с таким логином уже существует"))
            return@post
        }

        call.sessions.set(UserSession(userId = newId, username = req.username))
        call.respond(HttpStatusCode.Created, AuthResponse(username = req.username))
    }

    // POST /api/auth/login
    post("/auth/login") {
        val req = call.receive<AuthRequest>()

        val row = transaction {
            Users.selectAll()
                .where { Users.username eq req.username }
                .singleOrNull()
        }

        if (row == null || !BCrypt.checkpw(req.password, row[Users.passwordHash])) {
            call.respond(HttpStatusCode.Unauthorized, mapOf("error" to "Неверный логин или пароль"))
            return@post
        }

        call.sessions.set(UserSession(userId = row[Users.id], username = row[Users.username]))
        call.respond(HttpStatusCode.OK, AuthResponse(username = row[Users.username]))
    }

    // POST /api/auth/logout
    post("/auth/logout") {
        call.sessions.clear<UserSession>()
        call.respond(HttpStatusCode.NoContent)
    }

    // GET /api/auth/me
    get("/auth/me") {
        val session = call.sessions.get<UserSession>()
            ?: throw UnauthorizedException()
        call.respond(AuthResponse(username = session.username))
    }
}

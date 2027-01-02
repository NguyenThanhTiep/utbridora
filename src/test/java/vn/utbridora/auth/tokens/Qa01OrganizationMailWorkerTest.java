package vn.utbridora.auth.tokens;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailSendException;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Qa01OrganizationMailWorkerTest {
    private static final String RECIPIENT = "qa01@example.invalid";
    private static final String MESSAGE = "qa01-message";
    private final ActivationMailQueue queue = mock(ActivationMailQueue.class);
    private final ActivationMailCipher cipher = mock(ActivationMailCipher.class);
    private final EmailService email = mock(EmailService.class);

    @Test
    void OM01_disabledWorkerLeavesQueueUntouched() {
        var worker = new ActivationMailWorker(queue, cipher, email, false);
        try {
            worker.tick();
            verifyNoInteractions(queue, cipher, email);
        } finally {
            worker.close();
        }
    }

    @Test
    void OM02_temporarySmtpFailureRemainsRetryable() throws InterruptedException {
        var item = queueItem("ORG_EXISTING_LOGIN_V1");
        doThrow(new MailSendException("Fixture transport unavailable"))
            .when(email).organizationLogin(RECIPIENT, MESSAGE);

        tickAndAwait(item);

        verify(email).organizationLogin(RECIPIENT, MESSAGE);
        verify(queue).complete(item, "SMTP_TEMPORARY", false);
        verifyNoInteractions(cipher);
    }

    @Test
    void OM03_smtpAuthenticationFailureIsPermanent() throws InterruptedException {
        var item = queueItem("ORG_EXISTING_LOGIN_V1");
        doThrow(new MailAuthenticationException("Fixture authentication rejected"))
            .when(email).organizationLogin(RECIPIENT, MESSAGE);

        tickAndAwait(item);

        verify(email).organizationLogin(RECIPIENT, MESSAGE);
        verify(queue).complete(item, "SMTP_PERMANENT", true);
        verifyNoInteractions(cipher);
    }

    @Test
    void OM04_revokedPublicationNoticeIsNotSent() throws InterruptedException {
        var item = queueItem("PARTNER_PUBLICATION_INVITE_V1");
        when(queue.currentPublicationNotice(item)).thenReturn(false);

        tickAndAwait(item);

        verify(queue).currentPublicationNotice(item);
        verify(queue).complete(item, "SMTP_PERMANENT", true);
        verify(queue, never()).publicationInvitationId(anyString());
        verifyNoInteractions(email, cipher);
    }

    @Test
    void OM05_preparationFailureDoesNotBlockClaimableOrganizationNotice() throws InterruptedException {
        var item = queueItem("ORG_APPLICATION_SUBMITTED_V1");
        doThrow(new IllegalStateException("Fixture publication source unavailable"))
            .when(queue).preparePublicationNotices();

        tickAndAwait(item);

        var order = inOrder(queue, email);
        order.verify(queue).preparePublicationNotices();
        order.verify(email).organizationStatus(RECIPIENT, MESSAGE);
        order.verify(queue).complete(item, null, false);
        verifyNoInteractions(cipher);
    }

    private ActivationMailQueue.Dispatch queueItem(String template) {
        var item = new ActivationMailQueue.Dispatch("notice-fixture", MESSAGE, "claim-fixture", 1, RECIPIENT,
            null, "slot-fixture", "worker-fixture", 1, "operation-fixture", "actor-fixture", "org-fixture", template);
        var queued = new AtomicReference<>(item);
        when(queue.claim(anyString())).thenAnswer(invocation -> queued.getAndSet(null));
        return item;
    }

    private void tickAndAwait(ActivationMailQueue.Dispatch item) throws InterruptedException {
        var completed = new CountDownLatch(1);
        doAnswer(invocation -> {
            completed.countDown();
            return null;
        }).when(queue).complete(eq(item), nullable(String.class), anyBoolean());
        var worker = new ActivationMailWorker(queue, cipher, email, true);
        try {
            worker.tick();
            assertTrue(completed.await(5, TimeUnit.SECONDS), "Worker did not complete the fixture dispatch");
        } finally {
            worker.close();
        }
    }
}
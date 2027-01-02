package vn.utbridora.auth.modules.cooperation.application;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.modules.student.application.*;
import vn.utbridora.auth.modules.cooperation.integration.JdbcProfileShareRead;
import static org.junit.jupiter.api.Assertions.*;

class ProfileReadTransactionPolicyTest {
 @Test void identityUsesCallerConnectionAndExpectedDenialsRemainCatchable(){
  var method=Arrays.stream(PlacementCandidateIdentity.class.getMethods()).filter(m->m.getName().equals("read")).findFirst().orElseThrow();
  var tx=method.getAnnotation(Transactional.class);assertEquals(Propagation.REQUIRED,tx.propagation());assertTrue(List.of(tx.noRollbackFor()).contains(OperationFailure.class));
 }
 @Test void profileReadBoundariesDoNotPoisonAnEnclosingListOnExpectedDomainDenial(){
  for(var spec:List.of(new Object[]{StudentProfileProjectionService.class,"schoolOf"},new Object[]{StudentProfileProjectionService.class,"readAllowed"},new Object[]{JdbcProfileShareRead.class,"readCurrent"},new Object[]{StudentConsentService.class,"lockAndCheckForShare"},new Object[]{SchoolSharingPolicyService.class,"current"})){
   var method=Arrays.stream(((Class<?>)spec[0]).getMethods()).filter(m->m.getName().equals(spec[1])).findFirst().orElseThrow();
   var tx=method.getAnnotation(Transactional.class);assertEquals(Propagation.MANDATORY,tx.propagation());assertTrue(List.of(tx.noRollbackFor()).contains(OperationFailure.class),method.toString());
  }
 }
 @Test void labelListTransactionsPermitExistingPrivacyLocksAndAccessAudit(){
  for(var type:List.of(CaseLabels.class,CaseDirectory.class)){
   var method=Arrays.stream(type.getMethods()).filter(m->m.getName().equals("read")).findFirst().orElseThrow();assertFalse(method.getAnnotation(Transactional.class).readOnly());
  }
 }
}
